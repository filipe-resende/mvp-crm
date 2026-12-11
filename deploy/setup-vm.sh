#!/usr/bin/env bash
# Prepara uma VM Ubuntu 24.04 nova para rodar o MVP CRM. Rode uma vez, como root:
#   sudo bash deploy/setup-vm.sh
# Instala Docker, atualizações automáticas de segurança, firewall (SSH + 443, e o 443 só para a Cloudflare), swap de
# 2 GB e o backup diário. Serve para qualquer provedor com Ubuntu 24.04 (Hostinger, Hetzner...).
set -euo pipefail

if [[ $EUID -ne 0 ]]; then echo "Rode como root (sudo)." >&2; exit 1; fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-/opt/mvp-crm-backups}"

echo "==> Pacotes do sistema"
apt-get update
DEBIAN_FRONTEND=noninteractive apt-get -y upgrade
DEBIAN_FRONTEND=noninteractive apt-get -y install ca-certificates curl git ufw unattended-upgrades

echo "==> Atualizações automáticas de segurança"
dpkg-reconfigure -f noninteractive unattended-upgrades

echo "==> Docker (repositório oficial)"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  DEBIAN_FRONTEND=noninteractive apt-get -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "==> Swap de 2 GB (folga para o build e o SQL Server)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> Firewall: só SSH e HTTPS"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 443/tcp
ufw --force enable

echo "==> 443 só para a Cloudflare (iptables: INPUT e DOCKER-USER)"
# Portas publicadas pelo Docker não passam pelo ufw; o cloudflare-firewall.sh fecha o 443 para quem não é Cloudflare
# na própria VM, em qualquer provedor. Fica instalado fora do repositório porque o deploy.sh troca a versão do código.
install -m 755 "$REPO_DIR/deploy/cloudflare-firewall.sh" /usr/local/sbin/mvp-crm-cloudflare-firewall
cat > /etc/systemd/system/mvp-crm-cloudflare-firewall.service <<'UNIT'
[Unit]
Description=MVP CRM: porta 443 só para os IPs da Cloudflare
Wants=network-online.target
After=network-online.target docker.service ufw.service
Requires=docker.service
# Reaplica quando o Docker reinicia.
PartOf=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/mvp-crm-cloudflare-firewall

[Install]
WantedBy=multi-user.target docker.service
UNIT
cat > /etc/systemd/system/mvp-crm-cloudflare-firewall-refresh.service <<'UNIT'
[Unit]
Description=MVP CRM: atualiza a lista de IPs da Cloudflare
After=docker.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/mvp-crm-cloudflare-firewall
UNIT
cat > /etc/systemd/system/mvp-crm-cloudflare-firewall-refresh.timer <<'UNIT'
[Unit]
Description=MVP CRM: atualiza a lista de IPs da Cloudflare uma vez por dia

[Timer]
OnCalendar=daily
RandomizedDelaySec=1h
Persistent=true

[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable mvp-crm-cloudflare-firewall.service mvp-crm-cloudflare-firewall-refresh.timer
systemctl restart mvp-crm-cloudflare-firewall.service
systemctl start mvp-crm-cloudflare-firewall-refresh.timer

echo "==> Pastas de backup e segredos"
mkdir -p "$BACKUP_DIR" "$REPO_DIR/deploy/certs" "$REPO_DIR/deploy/secrets"
chown 10001:0 "$BACKUP_DIR"   # usuário "mssql" do container do SQL Server
chmod 700 "$REPO_DIR/deploy/certs" "$REPO_DIR/deploy/secrets"

echo "==> Backup diário às 03:00 (guarda 7 dias)"
cat > /etc/cron.d/mvp-crm-backup <<CRON
0 3 * * * root bash $REPO_DIR/deploy/backup.sh >> /var/log/mvp-crm-backup.log 2>&1
CRON
chmod 644 /etc/cron.d/mvp-crm-backup
chmod +x "$REPO_DIR/deploy/"*.sh

echo
echo "Pronto. Próximos passos (deploy/README.md):"
echo "  1. cp deploy/.env.example .env  e preencha DOMAIN, MSSQL_SA_PASSWORD e JWT_SIGNING_KEY"
echo "  2. copie o certificado de origem da Cloudflare para deploy/certs/origin.pem e origin.key"
echo "  3. bash deploy/deploy.sh"
