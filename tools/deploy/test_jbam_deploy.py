"""Tests of the deploy script: its rules, and a rehearsal with three small repos on a real Docker.

    python3 -m unittest discover -s tools/deploy -v

The rehearsal needs Linux and Docker, and cleans up unused images and build cache there, as the script does. So it only
runs when JBAM_DEPLOY_REHEARSAL=1 is set: in CI, or in a Docker of its own (docker:dind).
"""
import gzip
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import jbam_deploy as deploy

HERE = Path(__file__).parent
IMAGE = "nginx:1.27-alpine"


def check_run(name: str, conclusion: str | None = "success") -> dict:
    return {"name": name, "status": "completed" if conclusion else "in_progress", "conclusion": conclusion}


class Rules(unittest.TestCase):
    def answer(self, runs, required=(), ignored=("deploy",), age=0.0):
        return deploy.verdict(runs, list(required), list(ignored), age, 180)[0]

    def test_passed_checks_go(self):
        self.assertEqual(self.answer([check_run("test"), check_run("build", "skipped")]), "go")

    def test_a_failed_check_blocks_even_while_others_run(self):
        self.assertEqual(self.answer([check_run("test", "failure"), check_run("build", None)]), "blocked")
        self.assertEqual(self.answer([check_run("test", "cancelled")]), "blocked")

    def test_running_or_missing_checks_wait(self):
        self.assertEqual(self.answer([check_run("test"), check_run("build", None)]), "wait")
        self.assertEqual(self.answer([check_run("test")], required=["test", "build"], age=9999), "wait")

    def test_the_old_server_deploy_is_ignored(self):
        self.assertEqual(self.answer([check_run("deploy", "failure"), check_run("test")]), "go")

    def test_a_commit_without_checks_goes_after_the_grace_time(self):
        self.assertEqual(self.answer([], age=10), "wait")
        self.assertEqual(self.answer([], age=180), "go")

    def test_image_tags(self):
        self.assertEqual(deploy.image_tags("badminton-badminton-web"), ("badminton-badminton-web:latest", "badminton-badminton-web:jbam-prev"))
        self.assertEqual(deploy.image_tags("host:5000/app"), ("host:5000/app:latest", "host:5000/app:jbam-prev"))
        self.assertEqual(deploy.image_tags("app:2"), ("app:2", "app:jbam-prev"))

    def test_env_values(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "x.env"
            path.write_text("# KEY=no\nKEY=\"a=b\"\nEMPTY=\n\n", encoding="utf-8")
            self.assertEqual(deploy.read_env(path), {"KEY": "a=b", "EMPTY": ""})

    def test_the_example_config_is_complete(self):
        config = json.loads((HERE / "config.example.json").read_text(encoding="utf-8"))
        self.assertEqual(list(config["repos"]), ["backend", "frontend", "game"])  # The order they go live in.
        for repo in config["repos"].values():
            self.assertTrue({"url", "github", "branch", "project", "compose_files"} <= set(repo))
        for left, right in config["same_values"]:
            self.assertTrue(left.split(".")[0] in config["repos"] and right.split(".")[0] in config["repos"])


# Three repos shaped like the real ones: the same kinds of nginx lookups, volumes, bind mount and shared network.
SERVER = "server { listen %s; root /usr/share/nginx/html; %s }\n"
FILES = {
    "backend": {
        "Dockerfile": f"FROM {IMAGE}\nCOPY app.conf /etc/nginx/conf.d/default.conf\nCOPY version /usr/share/nginx/html/api/version\nCOPY migrate.sh /\nRUN sh -c 'test ! -e /usr/share/nginx/html/api/broken'\n",
        "app.conf": SERVER % (9000, ""),
        "api.conf": SERVER % (80, "location /api { proxy_pass http://backend:9000; }"),
        "migrate.sh": "set -e; cat /usr/share/nginx/html/api/version >> /data/db\n",
        ".gitignore": ".env\n",
        "docker-compose.yml": f"""
services:
  mysql:
    image: {IMAGE}
    volumes: [mysql_data:/data]
    networks: [net]
  backend:
    build: .
    env_file: [.env]
    volumes: [mysql_data:/data]
    healthcheck: {{ test: ["CMD", "wget", "-qO", "/dev/null", "http://127.0.0.1:9000/api/version"], interval: 1s, retries: 5 }}
    stop_grace_period: 1s
    networks: [net]
  api:
    image: {IMAGE}
    volumes: ["./api.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [backend]
    stop_grace_period: 1s
    networks: [net]
volumes: {{ mysql_data: }}
networks: {{ net: {{ name: jb_net }} }}
""",
    },
    "frontend": {
        "Dockerfile": f"FROM {IMAGE}\nCOPY web.conf /etc/nginx/conf.d/default.conf\nCOPY version /usr/share/nginx/html/version\n",
        ".env": "SECRET=committed\n",  # As in the real web repo.
        "web.conf": SERVER % (80, "location /api { proxy_pass http://api:80; } location ^~ /badminton/ { resolver 127.0.0.11 valid=1s; set $up badminton-web:80; proxy_pass http://$up; }"),
        "docker-compose.yml": "services:\n  web:\n    build: .\n    stop_grace_period: 1s\n    ports: ['80:80']\n    networks: [jb_net]\nnetworks: { jb_net: { external: true } }\n",
    },
    "game": {
        "Dockerfile": f"FROM {IMAGE} AS web\nCOPY version /usr/share/nginx/html/badminton/version\nFROM {IMAGE} AS match\nCOPY rooms /usr/share/nginx/html/healthz\n",
        "rooms": '{"rooms": 0}\n',
        ".gitignore": ".env\n",
        "docker-compose.yml": """
services:
  badminton-web: { build: { context: ., target: web }, stop_grace_period: 1s, networks: [net] }
  badminton-match: { build: { context: ., target: match }, stop_grace_period: 1s, volumes: ["match-history:/data"], networks: [net] }
volumes: { match-history: }
networks: { net: { external: true, name: jb_net } }
""",
    },
}


def sh(*command: str, cwd=None, ok=True) -> str:
    done = subprocess.run(command, cwd=cwd, text=True, capture_output=True)
    if ok and done.returncode:
        raise AssertionError(f"{command}: {done.stdout}{done.stderr}")
    return done.stdout.strip()


@unittest.skipUnless(os.environ.get("JBAM_DEPLOY_REHEARSAL") == "1", "set JBAM_DEPLOY_REHEARSAL=1 in a Docker of its own")
class Rehearsal(unittest.TestCase):
    """One story from the first install on; the steps build on each other."""

    @classmethod
    def setUpClass(cls):
        cls.root = Path(tempfile.mkdtemp(prefix="jbam-rehearsal-"))
        cls.home = cls.root / "home"
        cls.checks: dict[str, list[dict]] = {}
        checks = cls.checks

        class GitHub(BaseHTTPRequestHandler):
            def do_GET(self):
                sha = self.path.split("/commits/")[1].split("/")[0]
                body = json.dumps({"check_runs": checks.get(sha, [])}).encode()
                self.send_response(200)
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *_):
                pass

        cls.github = ThreadingHTTPServer(("127.0.0.1", 0), GitHub)
        threading.Thread(target=cls.github.serve_forever, daemon=True).start()

        config = json.loads((HERE / "config.example.json").read_text(encoding="utf-8"))
        config.update(github_api=f"http://127.0.0.1:{cls.github.server_port}", public_url="http://127.0.0.1:1/", min_free_gb=0,
                      no_checks_grace_seconds=0, blocked_retry_seconds=0, health_seconds=3, keep_backups=2)
        get = lambda service, url: {"service": service, "command": ["wget", "-qO", "/dev/null", url]}
        for name, repo in config["repos"].items():
            repo.update(url=str(cls.root / "origin" / name), branch="main", compose_files=["docker-compose.yml"], required_checks=["test"], ignored_checks=["deploy"])
        backend, frontend, game = config["repos"].values()
        backend.update(services=["mysql", "backend", "api"], data_volumes=["mysql_data"], health=[get("api", "http://127.0.0.1/api/version")],
                       before_switch=[["up", "-d", "--no-build", "--wait", "mysql"], ["run", "--rm", "--no-deps", "-T", "backend", "sh", "/migrate.sh"]])
        backend["backups"][0]["command"] = ["cat", "/data/db"]
        frontend["compose_files"].append("../../frontend.server.yml")
        frontend["health"] = [get("web", "http://127.0.0.1/version")]
        game["health"] = [get("badminton-web", "http://127.0.0.1/badminton/version")]
        game["idle"]["command"] = ["wget", "-qO-", "http://127.0.0.1/healthz"]
        game["backups"] = []
        cls.config = config

        for name, files in FILES.items():
            folder = cls.root / "origin" / name
            folder.mkdir(parents=True)
            sh("git", "init", "-q", "-b", "main", cwd=folder)
            cls.publish(name, "1", files)

        # Stands in for the server as it is: the tunnel's network, and the old web container behind the tunnel's name.
        sh("docker", "network", "create", "server_server")
        sh("docker", "run", "-d", "--name", "landing", "--network", "server_server", "-p", "80:80", IMAGE)

        (cls.home / "env").mkdir(parents=True)
        cls.write_config()
        env = {**os.environ, "JBAM_DEPLOY_HOME": str(cls.home)}
        for _ in range(2):  # Running it again must change nothing.
            subprocess.run(["bash", str(HERE / "install.sh")], check=True, env=env, stdout=subprocess.DEVNULL)
        for name in FILES:
            (cls.home / "env" / f"{name}.env").write_text("SECRET=hush\n")

    @classmethod
    def tearDownClass(cls):
        cls.github.shutdown()
        for repo in cls.config["repos"].values():
            ids = sh("docker", "ps", "-aq", "--filter", f"label=com.docker.compose.project={repo['project']}").split()
            if ids:
                sh("docker", "rm", "-f", *ids)
        sh("docker", "rm", "-f", "landing", ok=False)
        sh("docker", "network", "rm", "server_server", ok=False)
        sh("docker", "volume", "rm", "bam_backend_mysql_data", "badminton_match-history", ok=False)
        sh("docker", "network", "rm", "jb_net", ok=False)
        shutil.rmtree(cls.root)

    @classmethod
    def write_config(cls):
        (cls.home / "config.json").write_text(json.dumps(cls.config))

    @classmethod
    def publish(cls, name: str, version: str, files: dict[str, str] | None = None, result: str | None = "success") -> str:
        """Push a commit to a repo, with its test finished or, for None, still running."""
        folder = cls.root / "origin" / name
        for file, text in {**(files or {}), "version": f"{name} {version}\n"}.items():
            (folder / file).write_text(text)
        sh("git", "add", "-A", cwd=folder)
        sh("git", "-c", "user.name=t", "-c", "user.email=t@localhost", "commit", "-qm", version, cwd=folder)
        sha = sh("git", "rev-parse", "HEAD", cwd=folder)
        cls.checks[sha] = [check_run("test", result), check_run("deploy", "failure")]
        return sha

    def deployer(self, *arguments: str) -> tuple[int, str]:
        done = subprocess.run([sys.executable, str(self.home / "jbam_deploy.py"), *arguments], text=True, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, env={**os.environ, "JBAM_DEPLOY_HOME": str(self.home)})
        self.output = done.stdout
        return done.returncode, done.stdout

    def tick(self, code: int = 0) -> str:
        got, output = self.deployer("tick")
        self.assertEqual(got, code, output)
        return output

    def short(self, name: str) -> str:
        return sh("git", "rev-parse", "HEAD", cwd=self.root / "origin" / name)[:7]

    def id(self, project: str, service: str) -> str:
        return deploy.container(project, service)

    def seen(self) -> list[str]:
        """What a visitor gets, all through the web container as on the real site."""
        web = self.id("bam_frontend", "web")
        return [sh("docker", "exec", web, "wget", "-qO-", f"http://127.0.0.1{path}", ok=False) for path in ("/api/version", "/version", "/badminton/version")]

    def test_story(self):
        with self.subTest("a wrong project name never starts an empty database"):
            self.assertIn("không thấy dữ liệu cũ bam_backend_mysql_data", self.tick())
            self.assertIn("[frontend] " + self.short("frontend") + ": chờ backend chạy trước", self.output)
            self.assertIsNone(self.id("bam_backend", "mysql"))
            self.assertEqual(self.deployer("doctor")[0], 1)
            self.assertNotIn("hush", self.output)

        with self.subTest("the first install brings up all three, in order"):
            self.config["repos"]["backend"]["first_install"] = True
            self.write_config()
            self.tick()
            self.assertEqual(self.seen(), ["backend 1", "frontend 1", "game 1"])
            sh("docker", "stop", "-t", "1", "landing")
            visitor = sh("docker", "run", "--rm", "--network", "server_server", IMAGE, "wget", "-qO-", "http://landing:80/version")
            self.assertEqual(visitor, "frontend 1")  # The tunnel now reaches the new container by the old name.
            self.config["repos"]["backend"]["first_install"] = False
            self.write_config()

        with self.subTest("nothing new, nothing happens"):
            before = sh("docker", "ps", "-q")
            self.assertEqual(self.tick(), "")
            self.assertEqual(sh("docker", "ps", "-q"), before)

        with self.subTest("a new backend: data backed up and migrated, changed api.conf used, web still finds it"):
            conf = FILES["backend"]["api.conf"].replace("location /api {", "location /conf { return 200 new; } location /api {")
            self.publish("backend", "2", {"api.conf": conf})
            self.tick()
            self.assertEqual(self.seen(), ["backend 2", "frontend 1", "game 1"])
            self.assertEqual(sh("docker", "exec", self.id("bam_backend", "api"), "wget", "-qO-", "http://127.0.0.1/conf"), "new")
            self.assertEqual(sh("docker", "exec", self.id("bam_backend", "mysql"), "cat", "/data/db"), "backend 1\nbackend 2")
            backups = list((self.home / "backups").glob("*.sql.gz"))
            self.assertEqual([gzip.open(b, "rt").read() for b in backups], ["backend 1\n"])
            self.assertEqual(backups[0].stat().st_mode & 0o777, 0o600)

        with self.subTest("running and failed tests keep a version out"):
            sha = self.publish("game", "2", result=None)
            self.assertIn("đang chờ test", self.tick())
            self.checks[sha][0] = check_run("test", "failure")
            self.assertIn("test trên GitHub lỗi: test", self.tick())
            self.assertEqual(self.seen()[2], "game 1")
            self.checks[sha][0] = check_run("test")

        with self.subTest("it waits for a match to end; the match server is not restarted when only the web changed"):
            match = self.id("badminton", "badminton-match")
            rooms = lambda n: sh("docker", "exec", match, "sh", "-c", f"echo '{{\"rooms\": {n}}}' > /usr/share/nginx/html/healthz")
            rooms(3)
            self.assertIn("đang có 3 phòng chơi", self.tick())
            self.assertEqual(self.seen()[2], "game 1")
            rooms(0)
            self.tick()
            self.assertEqual(self.seen()[2], "game 2")
            self.assertEqual(self.id("badminton", "badminton-match"), match)

        with self.subTest("a version that does not build leaves the site alone, is tried again, then given up"):
            good = FILES["frontend"]["Dockerfile"]
            web = self.id("bam_frontend", "web")
            self.publish("frontend", "2", {"Dockerfile": good + "RUN false\n"})
            for _ in range(3):
                self.assertIn("web đang chạy không bị ảnh hưởng", self.tick(1))
            self.assertEqual(self.tick(), "")
            self.assertEqual((self.id("bam_frontend", "web"), self.seen()[1]), (web, "frontend 1"))

        with self.subTest("a version that does not answer is taken back"):
            self.publish("frontend", "3", {"Dockerfile": good + "RUN rm /usr/share/nginx/html/version\n"})
            self.assertIn("đã quay về bản cũ", self.tick(1))
            self.assertEqual(self.seen(), ["backend 2", "frontend 1", "game 2"])
            self.assertEqual((self.home / "src" / "frontend" / ".env").read_text(), "SECRET=hush\n")
            self.assertEqual(self.tick(), "")

        with self.subTest("a failed migration stops before the switch"):
            backend = self.id("bam_backend", "backend")
            self.publish("backend", "3", {"migrate.sh": "exit 1\n"})
            self.assertIn("web đang chạy không bị ảnh hưởng", self.tick(1))
            self.assertEqual((self.id("bam_backend", "backend"), self.seen()[0]), (backend, "backend 2"))
            self.publish("backend", "4", {"migrate.sh": FILES["backend"]["migrate.sh"]})
            self.tick()
            self.assertEqual(self.seen()[0], "backend 4")
            self.assertEqual(len(list((self.home / "backups").glob("*.sql.gz"))), 2)  # keep_backups

        with self.subTest("cut off after the switch, the next run still knows the version before"):
            web = self.id("bam_frontend", "web")
            self.publish("frontend", "4", {"Dockerfile": good + "RUN rm /usr/share/nginx/html/version\n"})
            process = subprocess.Popen([sys.executable, str(self.home / "jbam_deploy.py"), "tick"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                       env={**os.environ, "JBAM_DEPLOY_HOME": str(self.home)}, start_new_session=True)
            until = time.time() + 60
            while self.id("bam_frontend", "web") in (web, None) and time.time() < until:
                time.sleep(0.1)
            os.killpg(process.pid, signal.SIGKILL)
            process.wait()
            self.assertIn("deploy dở dang", self.deployer("status")[1])
            self.assertIn("đã quay về bản cũ", self.tick(1))
            self.assertEqual(self.seen()[1], "frontend 1")

        with self.subTest("by hand: back one version, stay there, and on with the next commit"):
            self.publish("frontend", "5", {"Dockerfile": good})
            self.tick()
            self.assertEqual(self.deployer("rollback", "frontend")[0], 0, self.output)
            self.assertEqual(self.seen()[1], "frontend 1")
            self.assertEqual(self.tick(), "")
            self.assertEqual(self.deployer("rollback", "frontend")[0], 1)
            self.assertEqual(self.deployer("redeploy", "frontend")[0], 0, self.output)
            self.assertEqual(self.seen()[1], "frontend 5")

        with self.subTest("a changed env file is used after redeploy"):
            (self.home / "env" / "backend.env").write_text("SECRET=other\n")
            self.assertEqual(self.deployer("redeploy", "backend")[0], 0, self.output)
            self.assertEqual(sh("docker", "exec", self.id("bam_backend", "backend"), "printenv", "SECRET"), "other")
            self.assertEqual(self.seen(), ["backend 4", "frontend 5", "game 2"])


if __name__ == "__main__":
    unittest.main()
