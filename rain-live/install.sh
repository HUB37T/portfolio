#!/bin/sh
# Live Rain demo: read-only API + hourly prediction pipeline. Run as root from a folder holding
# src/ and models/rain-random-forest-v1/ (from the MLOps-Rain-Prediction repo) and dist/ (the built dashboard).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
app=/opt/rain-live

apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq python3-venv >/dev/null

if [ -z "$(swapon --noheadings)" ]; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap -q /swapfile && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >>/etc/fstab
fi

id rain >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin rain
rm -rf "$app/src" "$app/models"
mkdir -p "$app/models" "$app/data/raw" "$app/data/processed" "$app/data/quarantine" "$app/data/predictions" /var/www/rain-live
cp -r "$here/src" "$app/src"
cp -r "$here/models/rain-random-forest-v1" "$app/models/"
rm -rf /var/www/rain-live/*
cp -r "$here/dist/." /var/www/rain-live/
# the way back to the portfolio; the dashboard itself is built from another repository
sed -i 's|<div id="root"></div>|<nav style="padding:14px 16px 0;font:600 15px system-ui,sans-serif"><a href="/" style="display:inline-block;padding:4px 12px;border:1px solid #4a5a5c;border-radius:8px;color:#f4f1e8;text-decoration:none">← Back</a></nav>&|' /var/www/rain-live/index.html
chmod -R u=rwX,go=rX "$app/src" "$app/models" /var/www/rain-live
chown -R rain:rain "$app/data"

[ -x "$app/.venv/bin/pip" ] || python3 -m venv "$app/.venv"
# the versions the model was checked with
"$app/.venv/bin/pip" install -q --no-cache-dir --only-binary=:all: \
  numpy==2.5.3 scipy==1.18.1 scikit-learn==1.9.0 pandas==3.0.5 joblib==1.6.0 threadpoolctl==3.6.0 \
  fastapi==0.141.1 starlette==1.6.0 pydantic==2.13.5 uvicorn==0.52.4 httpx==0.28.1

common="User=rain
WorkingDirectory=$app
Environment=PYTHONPATH=$app/src PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
Environment=RAIN_MODEL_DIR=$app/models/rain-random-forest-v1
Environment=RAIN_PREDICTION_DB_PATH=$app/data/predictions/predictions.db
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
ReadWritePaths=$app/data"

# shortcut: the API asks Open-Meteo on every weather request; add a short cache if traffic grows
cat >/etc/systemd/system/rain-api.service <<EOF
[Unit]
Description=Rain demo API (read only)
After=network-online.target
Wants=network-online.target

[Service]
$common
ExecStart=$app/.venv/bin/uvicorn rain_prediction.api.main:app --host 127.0.0.1 --port 8000
Restart=on-failure
MemoryMax=200M

[Install]
WantedBy=multi-user.target
EOF

cat >/etc/systemd/system/rain-pipeline.service <<EOF
[Unit]
Description=Hourly rain ingestion, preprocessing and prediction
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
$common
ExecStart=$app/.venv/bin/python src/data/ingest_data.py
ExecStart=$app/.venv/bin/python src/data/preprocess.py --raw-dir data/raw/open_meteo --processed-dir data/processed --quarantine-dir data/quarantine
ExecStart=$app/.venv/bin/python -m rain_prediction.inference.job --model-dir models/rain-random-forest-v1 --processed-dir data/processed --database-path data/predictions/predictions.db
# every run saves new files; keep a few days so the small disk does not fill
ExecStartPost=/usr/bin/find data/raw data/processed data/quarantine -type f -mtime +3 -delete
MemoryMax=400M
Nice=10
TimeoutStartSec=8min
EOF

cat >/etc/systemd/system/rain-pipeline.timer <<EOF
[Unit]
Description=Rain prediction every hour (it must finish before minute 10)

[Timer]
OnCalendar=*-*-* *:02:00
AccuracySec=10s

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable -q rain-api rain-pipeline.timer
systemctl restart rain-api rain-pipeline.timer
for i in $(seq 30); do curl -sf -o /dev/null http://127.0.0.1:8000/api/v1/predictions/current && break; sleep 1; done
curl -sf -o /dev/null http://127.0.0.1:8000/api/v1/predictions/current && echo "rain api ok"
