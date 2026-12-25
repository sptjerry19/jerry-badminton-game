#!/usr/bin/env bash
# Sets up the pull-based deploy on the server. Run it as the user that runs Docker, not as root:
#   bash tools/deploy/install.sh
# Safe to run again, also to update the script: config, env files, backups and running containers are left alone.
# It does not start deploying; that is the last command it prints. Guide: docs/deploy-laptop.md.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
home="${JBAM_DEPLOY_HOME:-$HOME/jbam-deploy}"

[ "$(id -u)" -ne 0 ] || { echo "Chạy bằng user thường, không dùng sudo." >&2; exit 1; }
for tool in git docker python3; do
  command -v "$tool" >/dev/null || { echo "Chưa cài $tool." >&2; exit 1; }
done
python3 -c 'import sys; sys.exit(sys.version_info < (3, 10))' || { echo "Cần Python 3.10 trở lên." >&2; exit 1; }
docker compose version >/dev/null || { echo "Chưa có Docker Compose v2." >&2; exit 1; }

mkdir -p "$home/src" "$home/backups" "$home/env"
chmod 700 "$home/env" "$home/backups"
install -m 755 "$here/jbam_deploy.py" "$home/jbam_deploy.py"
install -m 644 "$here/frontend.server.yml" "$home/frontend.server.yml"
[ -f "$home/config.json" ] || cp "$here/config.example.json" "$home/config.json"

# Clones of its own: a folder you work in is never overwritten.
python3 - "$home/config.json" <<'PY' | while IFS=$'\t' read -r name url; do
import json, sys
for name, repo in json.load(open(sys.argv[1], encoding="utf-8"))["repos"].items():
    print(name, repo["url"], sep="\t")
PY
  [ -d "$home/src/$name/.git" ] || git clone --quiet "$url" "$home/src/$name" </dev/null
done

cat > "$home/jbam-deploy.service" <<EOF
[Unit]
Description=Deploy new versions of Jbam and the badminton game
Wants=network-online.target
After=network-online.target docker.service

[Service]
Type=oneshot
User=$(id -un)
Environment=JBAM_DEPLOY_HOME=$home
ExecStart=/usr/bin/env python3 $home/jbam_deploy.py tick
TimeoutStartSec=3h
Nice=10
EOF

cat > "$home/jbam-deploy.timer" <<'EOF'
[Unit]
Description=Look for new versions of Jbam and the badminton game

[Timer]
OnBootSec=2min
OnUnitInactiveSec=2min

[Install]
WantedBy=timers.target
EOF

cat <<EOF
Đã cài vào $home. Chưa deploy gì. Làm tiếp:
  1. Chép file .env đang dùng của từng repo thành:
       $home/env/backend.env  $home/env/frontend.env  $home/env/game.env
     rồi: chmod 600 $home/env/*.env
  2. Sửa $home/config.json nếu cần, rồi kiểm tra: python3 $home/jbam_deploy.py doctor
  3. Khi doctor không còn LỖI, bật tự động deploy:
       sudo cp $home/jbam-deploy.service $home/jbam-deploy.timer /etc/systemd/system/
       sudo systemctl daemon-reload && sudo systemctl enable --now jbam-deploy.timer
EOF
