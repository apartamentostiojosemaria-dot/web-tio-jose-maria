#!/usr/bin/env bash
# Runs ON the server, as root, from the uploaded folder. Safe to repeat. Never prints a secret.
set -euo pipefail
ORIGEN="$(cd "$(dirname "$0")/.." && pwd)"
id tjmrobot >/dev/null 2>&1 || useradd --system --home-dir /var/lib/robot-misterplan --shell /usr/sbin/nologin tjmrobot
install -d -m 755 /opt/robot-misterplan
install -d -m 700 /etc/robot-misterplan
install -m 644 "$ORIGEN"/{package.json,config.json,robot.mjs,plan.mjs,pagina.js} /opt/robot-misterplan/
( cd /opt/robot-misterplan && npm install --omit=dev --no-audit --no-fund --silent )
[ -s /etc/robot-misterplan/token ] || ( umask 077; openssl rand -hex 32 > /etc/robot-misterplan/token )
install -m 644 "$ORIGEN/instalar/robot-misterplan.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable robot-misterplan >/dev/null 2>&1
echo "huella del token: $(tr -d '\n' < /etc/robot-misterplan/token | sha256sum | cut -d' ' -f1)"
[ -s /etc/robot-misterplan/clave ] && [ -s /etc/robot-misterplan/usuario ] && systemctl restart robot-misterplan && echo "robot reiniciado" || echo "falta el usuario o la clave: el robot no arranca"
