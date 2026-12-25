#!/usr/bin/env python3
"""Pull-based deploy of Jbam's three repos (backend, web, game) on one server.

A systemd timer runs `tick`. For each repo it looks at the release branch on GitHub and, when there is a new commit
whose checks passed, builds it, backs up the data, switches the containers over and checks them. If the new version
does not come up, the previous one is put back. Nothing connects to the server from outside and GitHub holds no keys.

Commands: tick, status, doctor, redeploy <repo>, rollback <repo>. Guide: docs/deploy-laptop.md.
Needs Python 3.10+, git and Docker Compose v2; no Python packages.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HOME = Path(os.environ.get("JBAM_DEPLOY_HOME", Path.home() / "jbam-deploy"))
PASSED = {"success", "neutral", "skipped"}
AGENT = {"User-Agent": "deploy-script"}


class DeployError(Exception):
    """A step failed. The message is meant for the person reading the log."""


def log(message: str) -> None:
    print(message, flush=True)


def run(command: list[str], cwd: Path | None = None, timeout: int | None = None, show: bool = False) -> str:
    """Run a command and return its output. With `show` the output goes to the log instead."""
    # Without attestations an unchanged build keeps its image id, so its container is not restarted for nothing.
    env = {**os.environ, "BUILDX_NO_DEFAULT_ATTESTATIONS": "1", "GIT_TERMINAL_PROMPT": "0"}
    pipe = None if show else subprocess.PIPE
    try:
        done = subprocess.run(command, cwd=cwd, env=env, timeout=timeout, text=True, stdin=subprocess.DEVNULL, stdout=pipe, stderr=pipe)
    except subprocess.TimeoutExpired:
        raise DeployError(f"quá {timeout} giây chưa xong: {' '.join(command[:8])}") from None
    except FileNotFoundError as error:
        raise DeployError(f"không tìm thấy {error.filename}") from None
    if done.returncode:
        detail = "" if show else "\n" + "\n".join((done.stderr or done.stdout or "").strip().splitlines()[-15:])
        raise DeployError(f"lệnh lỗi (mã {done.returncode}): {' '.join(command[:12])}{detail}")
    return "" if show else done.stdout


def verdict(runs: list[dict], required: list[str], ignored: list[str], age: float, grace: float) -> tuple[str, str]:
    """Decide from GitHub's check runs: ('go' | 'wait' | 'blocked', reason).

    A commit that starts no checks (path filters) is let through after `grace` seconds, unless some are required.
    """
    runs = [r for r in runs if r["name"] not in ignored]
    failed = {r["name"] for r in runs if r["status"] == "completed" and r["conclusion"] not in PASSED}
    if failed:
        return "blocked", "test trên GitHub lỗi: " + ", ".join(sorted(failed))
    running = {r["name"] for r in runs if r["status"] != "completed"}
    if running:
        return "wait", "đang chờ test: " + ", ".join(sorted(running))
    missing = set(required) - {r["name"] for r in runs}
    if missing:
        return "wait", "chưa thấy test: " + ", ".join(sorted(missing))
    if not runs and age < grace:
        return "wait", "chờ GitHub bắt đầu test"
    return "go", "test đạt" if runs else "commit này không có test"


def image_tags(image: str) -> tuple[str, str]:
    """The tag an image is run by, and the one its previous version is kept under."""
    name, colon, tag = image.rpartition(":")
    if not colon or "/" in tag:
        name, tag = image, "latest"
    return f"{name}:{tag}", f"{name}:jbam-prev"


def read_env(path: Path) -> dict[str, str]:
    """Values of an env file, for comparing them. They are never printed."""
    values = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        name, mark, value = line.strip().partition("=")
        if mark and not name.startswith("#"):
            values[name.strip()] = value.strip().strip("\"'")
    return values


def container(project: str, service: str) -> str | None:
    """Id of the running container of a compose service."""
    ids = run(["docker", "ps", "-q", "--filter", f"label=com.docker.compose.project={project}",
               "--filter", f"label=com.docker.compose.service={service}",
               "--filter", "label=com.docker.compose.oneoff=False"]).split()
    return ids[0] if ids else None


def exists(kind: str, name: str) -> bool:
    try:
        run(["docker", kind, "inspect", name])
        return True
    except DeployError:
        return False


class Repo:
    """One repo: its clone, its compose project and what the config says about it."""

    def __init__(self, name: str, config: dict, home: Path):
        self.name, self.config = name, config
        self.project: str = config["project"]
        self.services: list[str] = config.get("services", [])
        self.dir = home / "src" / name
        self.env = home / "env" / f"{name}.env"

    def git(self, *args: str) -> str:
        return run(["git", *args], cwd=self.dir, timeout=300).strip()

    def compose(self, *args: str, timeout: int = 600, show: bool = False) -> str:
        files = [part for file in self.config["compose_files"] for part in ("-f", file)]
        return run(["docker", "compose", "-p", self.project, *files, *args], cwd=self.dir, timeout=timeout, show=show)

    def newest(self) -> str:
        """The commit the release branch is at on GitHub."""
        branch = self.config["branch"]
        found = run(["git", "ls-remote", self.config["url"], f"refs/heads/{branch}"], timeout=60).split()
        if not found:
            raise DeployError(f"không có nhánh {branch} trên GitHub")
        return found[0]

    def images(self) -> list[str]:
        """Images this repo builds itself, by the names compose gives them."""
        known = json.loads(self.compose("config", "--format", "json"))["services"]
        wanted = self.services or list(known)
        missing = [name for name in wanted if name not in known]
        if missing:
            raise DeployError(f"commit này không có service: {', '.join(missing)}")
        return [known[name].get("image") or f"{self.project}-{name}" for name in wanted if "build" in known[name]]

    def checkout(self, sha: str) -> None:
        self.git("checkout", "--quiet", "--force", "--detach", sha)
        link = self.dir / ".env"
        # The web repo has a .env committed; the checkout puts it back each time. The server's own values replace it.
        if link.exists() and not link.is_symlink() and not self.git("ls-files", ".env"):
            raise DeployError(f"{link} là file thật; hãy chuyển nội dung sang {self.env} rồi xóa file đó")
        link.unlink(missing_ok=True)
        link.symlink_to(self.env)


class Deployer:
    def __init__(self, home: Path):
        self.home = home
        path = home / "config.json"
        if not path.exists():
            raise DeployError(f"chưa có {path}; chạy install.sh trước")
        self.config = json.loads(path.read_text(encoding="utf-8"))
        self.repos = {name: Repo(name, c, home) for name, c in self.config["repos"].items()}
        self.state_file = home / "state.json"
        self.state: dict[str, dict] = json.loads(self.state_file.read_text()) if self.state_file.exists() else {}

    def save(self) -> None:
        # Written beside and moved over, so losing power never leaves half a file.
        part = self.state_file.with_suffix(".part")
        with part.open("w") as file:
            json.dump(self.state, file, indent=2)
            file.flush()
            os.fsync(file.fileno())
        part.replace(self.state_file)

    # --- deciding -----------------------------------------------------------------------------------------------------

    def check_runs(self, repo: Repo, sha: str) -> list[dict]:
        url = f"{self.config['github_api']}/repos/{repo.config['github']}/commits/{sha}/check-runs?per_page=100"
        with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=20) as answer:
            return json.load(answer)["check_runs"]

    def tick(self, name: str) -> bool:
        """Deploy a repo if it has something new. False when a deploy failed."""
        repo, state, now = self.repos[name], self.state.setdefault(name, {}), time.time()
        sha = repo.newest()
        if sha in (state.get("live"), state.get("bad")):
            return True
        if state.get("seen") != sha:
            state.update(seen=sha, seen_at=now, ask_at=0, tries=0)
            log(f"[{name}] có bản mới {sha[:7]}")
        if now < state["ask_at"]:
            return True
        answer, reason = self.may_deploy(repo, sha, now - state["seen_at"])
        if answer == "go":
            state.pop("waiting", None)
            log(f"[{name}] {sha[:7]}: {reason}, bắt đầu deploy")
            return self.deploy(repo, sha)
        # GitHub answers 60 questions an hour without a key, hence the longer pause when waiting will not help.
        state["ask_at"] = now + self.config["blocked_retry_seconds"] if answer == "blocked" else 0
        if state.get("waiting") != reason:
            log(f"[{name}] {sha[:7]}: {reason}")
        state["waiting"] = reason
        self.save()
        return True

    def may_deploy(self, repo: Repo, sha: str, age: float) -> tuple[str, str]:
        # The first time, the network and the servers it looks up have to be there.
        absent = [name for name in repo.config.get("needs", []) if not self.state.get(name, {}).get("live")]
        if absent:
            return "wait", f"chờ {', '.join(absent)} chạy trước"
        try:
            answer, reason = verdict(self.check_runs(repo, sha), repo.config.get("required_checks", []),
                                     repo.config.get("ignored_checks", []), age, self.config["no_checks_grace_seconds"])
        except (OSError, ValueError, KeyError) as error:
            return "blocked", f"chưa hỏi được GitHub ({error})"
        if answer != "go":
            return answer, reason
        idle = repo.config.get("idle")
        if idle and age < idle["max_wait_minutes"] * 60 and (rooms := self.playing(repo)):
            return "wait", f"đang có {rooms} phòng chơi, chờ trống rồi mới cập nhật"
        try:
            self.prepare(repo)
        except DeployError as error:
            return "blocked", str(error)
        return answer, reason

    def playing(self, repo: Repo) -> int:
        """Rooms open on the match server; a server that does not answer has none."""
        idle = repo.config["idle"]
        try:
            box = container(repo.project, idle["service"])
            return int(json.loads(run(["docker", "exec", box, *idle["command"]], timeout=20))[idle["count"]]) if box else 0
        except (DeployError, ValueError, KeyError):
            return 0

    def prepare(self, repo: Repo) -> None:
        """Refuse what would lose data or fail half way, then fetch the code."""
        if not repo.env.exists():
            raise DeployError(f"thiếu file cấu hình {repo.env}")
        free = shutil.disk_usage(self.home).free / 1e9
        if free < self.config["min_free_gb"]:
            raise DeployError(f"ổ đĩa chỉ còn {free:.1f} GB, cần {self.config['min_free_gb']} GB")
        for volume in [] if repo.config.get("first_install") else repo.config.get("data_volumes", []):
            if not exists("volume", f"{repo.project}_{volume}"):
                raise DeployError(f"không thấy dữ liệu cũ {repo.project}_{volume}. Sai \"project\" trong config.json thì web sẽ chạy "
                                  "với dữ liệu trống. Nếu đúng là cài mới thì đặt \"first_install\": true")
        repo.git("fetch", "--quiet", "origin", repo.config["branch"])

    # --- deploying ----------------------------------------------------------------------------------------------------

    def deploy(self, repo: Repo, sha: str) -> bool:
        state = self.state[repo.name]
        live, started = state.get("live"), time.time()
        # A deploy cut off by a power cut may have switched already.
        interrupted = switched = "busy" in state
        try:
            repo.checkout(sha)
            images = repo.images()
            if not interrupted:
                # After an interruption the tags already name the old images; tagging again would lose them.
                for image in images:
                    current, previous = image_tags(image)
                    if exists("image", current):
                        run(["docker", "tag", current, previous])
                state["busy"] = sha
                self.save()
            log(f"[{repo.name}] build")
            repo.compose("build", *repo.services, timeout=3600, show=True)
            self.backup(repo, sha)
            for step in repo.config.get("before_switch", []):
                log(f"[{repo.name}] {' '.join(step)}")
                repo.compose(*step, timeout=1800, show=True)
            switched = True
            self.switch(repo)
        except (DeployError, OSError) as error:
            log(f"[{repo.name}] LỖI: {error}")
            state["tries"] = state.get("tries", 0) + 1
            if switched or state["tries"] >= self.config["build_tries"]:
                state["bad"] = sha
            else:
                # Often only the network: npm, Composer or Docker Hub did not answer. The site was not touched.
                state["ask_at"] = time.time() + self.config["blocked_retry_seconds"]
            self.save()
            self.undo(repo, live, switched)
            return False
        if live != sha:
            state["previous"] = live
        state.update(live=sha, live_at=int(time.time()), tries=0)
        state.pop("busy", None)
        state.pop("bad", None)
        self.save()
        log(f"[{repo.name}] đang chạy {sha[:7]} (mất {time.time() - started:.0f} giây)")
        self.tidy()
        return True

    def backup(self, repo: Repo, sha: str) -> None:
        """Copy the data out of the volumes. A failed backup stops the deploy."""
        folder = self.home / "backups"
        folder.mkdir(mode=0o700, exist_ok=True)
        for item in repo.config.get("backups", []):
            box = container(repo.project, item["service"])
            if not box:
                if exists("volume", f"{repo.project}_{item['volume']}"):
                    raise DeployError(f"{item['service']} đang tắt nên không sao lưu được dữ liệu")
                continue
            target = folder / f"{repo.name}-{time.strftime('%Y%m%d-%H%M%S')}-{sha[:7]}.{item['kind']}.gz"
            part = target.with_name(target.name + ".part")
            os.close(os.open(part, os.O_CREAT | os.O_WRONLY | os.O_TRUNC, 0o600))
            with subprocess.Popen(["docker", "exec", box, *item["command"]], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE) as dump, gzip.open(part, "wb") as out:
                size = 0
                while block := dump.stdout.read(1 << 20):
                    size += out.write(block)
            if dump.returncode or not size:
                part.unlink()
                raise DeployError(f"sao lưu {item['service']} không thành công")
            part.replace(target)
            log(f"[{repo.name}] đã sao lưu {target}")
            for old in sorted(folder.glob(f"{repo.name}-*.{item['kind']}.gz"))[:-self.config["keep_backups"]]:
                old.unlink()

    def switch(self, repo: Repo) -> None:
        """Run the images that are there now and wait until they answer."""
        repo.compose("up", "-d", "--no-build", "--wait", "--wait-timeout", "300", *repo.services, timeout=900, show=True)
        for service in repo.config.get("restart_after", []):
            repo.compose("restart", service)
        # These nginx servers look up the other containers' addresses once, when they start.
        for other, service in repo.config.get("reload_nginx", []):
            if box := container(self.repos[other].project, service):
                run(["docker", "exec", box, "nginx", "-s", "reload"])
        for check in repo.config.get("health", []):
            until = time.time() + self.config["health_seconds"]
            while True:
                try:
                    repo.compose("exec", "-T", check["service"], *check["command"], timeout=30)
                    break
                except DeployError as error:
                    if time.time() > until:
                        raise DeployError(f"{check['service']} không trả lời: {error}") from None
                    time.sleep(2)

    def restore(self, repo: Repo, sha: str | None, switch: bool) -> None:
        """Bring back the kept images, and with them the compose files of their commit."""
        if sha:
            repo.checkout(sha)
        for image in repo.images():
            current, previous = image_tags(image)
            if exists("image", previous):
                run(["docker", "tag", previous, current])
        if switch:
            self.switch(repo)

    def undo(self, repo: Repo, live: str | None, switched: bool) -> None:
        """After a failed deploy: back to the version that ran before."""
        state = self.state[repo.name]
        try:
            if "busy" not in state:
                if live:
                    repo.checkout(live)
                return
            self.restore(repo, live, switch=switched and live is not None)
            state.pop("busy")
            if not switched:
                log(f"[{repo.name}] web đang chạy không bị ảnh hưởng")
            elif live:
                log(f"[{repo.name}] đã quay về bản cũ {live[:7]}")
            else:
                log(f"[{repo.name}] đây là lần deploy đầu nên không có bản cũ để tự quay về, cần xem tay")
        except (DeployError, OSError) as error:
            log(f"[{repo.name}] KHÔNG QUAY VỀ ĐƯỢC BẢN CŨ, cần xem tay: {error}")
        self.save()

    def tidy(self) -> None:
        for command in (["docker", "image", "prune", "-f"], ["docker", "builder", "prune", "-f", "--filter", "until=336h"]):
            try:
                run(command, timeout=600)
            except DeployError as error:
                log(f"dọn ổ đĩa không xong: {error}")

    # --- by hand ------------------------------------------------------------------------------------------------------

    def redeploy(self, name: str) -> bool:
        """Deploy the branch again: after an env change, or when a commit that failed deserves another try."""
        repo, state = self.repos[name], self.state.setdefault(name, {})
        state.pop("bad", None)
        state.update(ask_at=0, tries=0)
        if state.get("live") and repo.newest() == state["live"]:
            self.prepare(repo)
            return self.deploy(repo, state["live"])
        good = self.tick(name)
        if state.get("waiting"):
            log(f"[{name}] chưa deploy: {state['waiting']}")
        return good

    def rollback(self, name: str) -> bool:
        """Back to the version before the live one, until a newer commit arrives. The database is left alone."""
        repo, state = self.repos[name], self.state.get(name, {})
        live, previous = state.get("live"), state.get("previous")
        if not previous or "busy" in state:
            raise DeployError(f"{name} không có bản trước để quay về")
        self.restore(repo, previous, switch=True)
        state.update(live=previous, bad=live, previous=None, live_at=int(time.time()))
        self.save()
        log(f"[{name}] đã quay về {previous[:7]}; bản {live[:7]} sẽ không tự deploy lại")
        return True

    def status(self) -> None:
        for name in self.repos:
            state = self.state.get(name, {})
            at = time.strftime("từ %H:%M %d/%m", time.localtime(state["live_at"])) if state.get("live_at") else ""
            log(f"{name:9} {'đang chạy ' + state['live'][:7] if state.get('live') else 'chưa deploy lần nào'} {at}")
            for key, text in (("previous", "bản trước"), ("bad", "bản lỗi, bỏ qua"), ("waiting", "chờ"), ("busy", "deploy dở dang")):
                if state.get(key):
                    log(f"{'':9} {text}: {state[key] if key == 'waiting' else state[key][:7]}")

    def doctor(self) -> bool:
        """Look, change nothing, and print no secrets."""
        fine = True

        def check(ok: bool, text: str, hint: str = "") -> None:
            nonlocal fine
            fine = fine and ok
            log(f"  {'OK ' if ok else 'LỖI'} {text}{'' if ok or not hint else ' -> ' + hint}")

        def attempt(command: list[str]) -> str:
            try:
                return run(command, timeout=60).strip()
            except DeployError:
                return ""

        log("Máy")
        check(bool(attempt(["docker", "info", "--format", "{{.ServerVersion}}"])), "Docker chạy được không cần sudo", "sudo usermod -aG docker $USER rồi đăng nhập lại")
        check(bool(attempt(["docker", "compose", "version", "--short"])), "có Docker Compose v2")
        free = shutil.disk_usage(self.home).free / 1e9
        check(free >= self.config["min_free_gb"], f"ổ đĩa còn {free:.0f} GB")
        tunnel = attempt(["systemctl", "is-active", "cloudflared"]) == "active" or "cloudflared" in attempt(["docker", "ps", "--format", "{{.Image}}"])
        check(tunnel, "cloudflared đang chạy", "docker start cloudflared")
        try:
            with urllib.request.urlopen(urllib.request.Request(self.config["public_url"], headers=AGENT), timeout=20) as answer:
                code = answer.status
        except urllib.error.HTTPError as error:
            code = error.code
        except OSError:
            code = 0
        check(code == 200, f"{self.config['public_url']} trả về {code or 'không kết nối được'}")

        log("Project Docker đang có trên máy")
        for project in json.loads(attempt(["docker", "compose", "ls", "-a", "--format", "json"]) or "[]"):
            log(f"  {project['Name']}: {project['Status']}\n      {project['ConfigFiles']}")

        env = {}
        for name, repo in self.repos.items():
            log(f"{name} (project {repo.project}, nhánh {repo.config['branch']})")
            check((repo.dir / ".git").exists(), f"đã clone vào {repo.dir}")
            check(repo.env.exists(), f"có {repo.env}")
            if repo.env.exists():
                env[name] = read_env(repo.env)
                check(repo.env.stat().st_mode & 0o077 == 0, "file env chỉ mình bạn đọc được", f"chmod 600 {repo.env}")
            for volume in repo.config.get("data_volumes", []):
                full = f"{repo.project}_{volume}"
                check(exists("volume", full) or bool(repo.config.get("first_install")), f"có dữ liệu {full}", "xem lại \"project\" trong config.json")

        log("Giá trị phải giống nhau giữa các file env (không in ra)")
        for left, right in self.config.get("same_values", []):
            (a, x), (b, y) = left.split("."), right.split(".")
            if a in env and b in env:
                check(bool(env[a].get(x)) and env[a].get(x) == env[b].get(y), f"{left} = {right}")
        return fine


def main(arguments: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Tự deploy backend, web và game của Jbam trên máy này.")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("tick", help="xem ba repo và deploy bản mới (timer gọi lệnh này)")
    commands.add_parser("status", help="đang chạy bản nào")
    commands.add_parser("doctor", help="kiểm tra cài đặt, không thay đổi gì")
    commands.add_parser("redeploy", help="deploy lại, sau khi sửa env hoặc muốn thử lại bản lỗi").add_argument("repo")
    commands.add_parser("rollback", help="quay về bản trước").add_argument("repo")
    options = parser.parse_args(arguments)
    try:
        deployer = Deployer(HOME)
        if "repo" in options and options.repo not in deployer.repos:
            raise DeployError(f"không có repo {options.repo}; chọn một trong: {', '.join(deployer.repos)}")
        if options.command == "status":
            deployer.status()
            return 0
        if options.command == "doctor":
            return 0 if deployer.doctor() else 1
        import fcntl  # Linux only; kept here so the tests of the rules above also run elsewhere.
        with (HOME / "lock").open("w") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | (fcntl.LOCK_NB if options.command == "tick" else 0))
            except BlockingIOError:
                return 0
            deployer = Deployer(HOME)  # The state may have changed while waiting for the lock.
            if options.command != "tick":
                return 0 if getattr(deployer, options.command)(options.repo) else 1
            good = True
            for name in deployer.repos:
                try:
                    good = deployer.tick(name) and good
                except DeployError as error:
                    # One repo's trouble (no network, a missing branch) does not hold up the others.
                    log(f"[{name}] {error}")
            return 0 if good else 1
    except DeployError as error:
        log(f"LỖI: {error}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
