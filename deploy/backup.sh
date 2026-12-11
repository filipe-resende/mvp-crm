#!/usr/bin/env bash
# Backup completo do banco CrmApp para BACKUP_DIR (padrão /opt/mvp-crm-backups), guardando os últimos 7 dias.
# Roda pelo cron (deploy/setup-vm.sh) ou à mão: bash deploy/backup.sh
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

BACKUP_DIR="$(grep -E '^BACKUP_DIR=' .env 2>/dev/null | cut -d= -f2- || true)"
BACKUP_DIR="${BACKUP_DIR:-/opt/mvp-crm-backups}"
FILE="CrmApp-$(date +%Y%m%d-%H%M).bak"

# A senha fica só dentro do container (variável MSSQL_SA_PASSWORD), não passa pela linha de comando da VM.
docker compose -f docker-compose.prod.yml exec -T sqlserver bash -c \
  "/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P \"\$MSSQL_SA_PASSWORD\" -C -b -Q \
   \"BACKUP DATABASE [CrmApp] TO DISK = N'/var/opt/mssql/backup/$FILE' WITH INIT, CHECKSUM\""

find "$BACKUP_DIR" -name 'CrmApp-*.bak' -mtime +7 -delete
echo "$(date '+%F %T') backup ok: $BACKUP_DIR/$FILE"
