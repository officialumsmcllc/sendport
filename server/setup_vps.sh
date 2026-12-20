#!/bin/bash
set -e
test -s /etc/sendport-mta.env || { echo "Provision a root-only /etc/sendport-mta.env with MTA_SECRET_KEY first"; exit 1; }
chmod 600 /etc/sendport-mta.env
test -s /etc/letsencrypt/live/mail.getsendport.com/fullchain.pem
test -s /etc/letsencrypt/live/mail.getsendport.com/privkey.pem

SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "[1/5] Installing dependencies"
apt-get update -y
apt-get install -y python3 python3-pip python3-venv nginx curl ufw git

echo "📁 [2/5] Creating /opt/sendport-mta directory..."
mkdir -p /opt/sendport-mta
cd /opt/sendport-mta

python3 -m venv venv
./venv/bin/pip install --upgrade pip
./venv/bin/pip install fastapi uvicorn aiosmtplib dnspython dkimpy pydantic

echo "[3/5] Installing the local MTA release"
install -m 0644 "$SOURCE_DIR/mta_daemon.py" /opt/sendport-mta/mta_daemon.py

echo "🔧 [4/5] Creating Systemd Service..."
cat << 'SERVICE' > /etc/systemd/system/sendport-mta.service
[Unit]
Description=Sendport Autonomous Outbound MTA Engine
After=network.target

[Service]
Type=simple
User=root
WorkingDirectory=/opt/sendport-mta
ExecStart=/opt/sendport-mta/venv/bin/python /opt/sendport-mta/mta_daemon.py
Restart=always
RestartSec=3
Environment=PORT=8000
EnvironmentFile=/etc/sendport-mta.env
Environment=MTA_BIND=127.0.0.1
Environment=MTA_HELO_HOST=mail.getsendport.com

[Install]
WantedBy=multi-user.target
SERVICE

systemctl daemon-reload
systemctl enable sendport-mta
systemctl restart sendport-mta

echo "🌐 [5/5] Configuring Nginx Reverse Proxy..."
cat << 'NGINX' > /etc/nginx/sites-available/default
server {
    listen 443 ssl;
    listen [::]:443 ssl;
    ssl_certificate /etc/letsencrypt/live/mail.getsendport.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/mail.getsendport.com/privkey.pem;
    client_max_body_size 20m;
    server_name mail.getsendport.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
NGINX

nginx -t
systemctl restart nginx

echo "✅ [DONE] Sendport MTA is running! Checking health..."
sleep 2
curl -s http://127.0.0.1:8000/health
echo ""
echo "🎉 Setup complete! Server is ready."
