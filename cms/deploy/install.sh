#!/usr/bin/env bash
# Install or update the editor on the VM, from a copy of the cms folder: sudo bash deploy/install.sh
# Content, uploads and the password in /var/lib/porto are never overwritten.
set -euo pipefail
src="$(cd "$(dirname "$0")/.." && pwd)"

id porto >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin porto
install -d -m 755 /opt/porto-cms
install -m 644 "$src"/{porto.py,template.html,content.json,admin.html,admin.js} /opt/porto-cms/
install -m 644 "$src"/deploy/porto-admin.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable porto-admin
systemctl restart porto-admin   # rebuilds index.html from the saved content
sleep 3
systemctl is-active porto-admin
test -s /var/lib/porto/public/index.html

# switch the web server only once the page it will serve exists
caddy validate --adapter caddyfile --config "$src/deploy/Caddyfile"
if ! cmp -s "$src/deploy/Caddyfile" /etc/caddy/Caddyfile; then
  cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.bak
  install -m 644 "$src/deploy/Caddyfile" /etc/caddy/Caddyfile
  systemctl reload caddy || { cp /etc/caddy/Caddyfile.bak /etc/caddy/Caddyfile; systemctl reload caddy; exit 1; }
fi
id porto-backup >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin porto-backup
install -m 644 "$src"/backup.sh "$src"/deploy/setup-backup.sh /opt/porto-cms/
install -m 644 "$src"/deploy/porto-backup.{service,path,timer} /etc/systemd/system/
systemctl daemon-reload
systemctl enable porto-backup.path porto-backup.timer
systemctl restart porto-backup.path porto-backup.timer
echo installed
