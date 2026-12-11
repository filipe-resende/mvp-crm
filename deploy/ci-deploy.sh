#!/usr/bin/env bash
# Comando forçado da chave SSH do GitHub Actions (instalada pelo deploy/setup-ci-key.sh): seja qual for o comando
# enviado pela conexão, só roda o deploy. O texto enviado (SSH_ORIGINAL_COMMAND) é só a versão a publicar, validada
# pelo deploy.sh. Um deploy por vez (trava em /var/lock).
set -euo pipefail

ref="${SSH_ORIGINAL_COMMAND:-main}"
# Só nome de tag ou branch (nunca opções do deploy.sh, como --no-pull).
if [[ ! "$ref" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$ || "$ref" == *..* ]]; then
  echo "Versão inválida: '$ref'." >&2
  exit 2
fi
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

exec flock -w 1800 /var/lock/mvp-crm-deploy.lock bash "$dir/deploy.sh" "$ref"
