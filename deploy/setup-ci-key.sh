#!/usr/bin/env bash
# Cria a chave SSH que o GitHub Actions usa para publicar. Rode uma vez na VM, como root:
#   sudo bash deploy/setup-ci-key.sh
# A chave só consegue rodar o deploy (comando forçado deploy/ci-deploy.sh, sem terminal nem túneis). No fim, mostra
# os 3 valores para cadastrar em GitHub → Settings → Secrets and variables → Actions. Rodar de novo troca a chave.
set -euo pipefail

if [[ $EUID -ne 0 ]]; then echo "Rode como root (sudo)." >&2; exit 1; fi

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMMENT="github-actions-mvp-crm"
AUTH=/root/.ssh/authorized_keys

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
ssh-keygen -q -t ed25519 -N "" -C "$COMMENT" -f "$work/key"

install -m 700 -d /root/.ssh
touch "$AUTH" && chmod 600 "$AUTH"
sed -i "/ $COMMENT\$/d" "$AUTH"   # remove a chave anterior do GitHub Actions, se houver
echo "command=\"bash $REPO_DIR/deploy/ci-deploy.sh\",restrict $(cat "$work/key.pub")" >> "$AUTH"

ip="$(hostname -I | awk '{print $1}')"
host_key="$(cut -d' ' -f1,2 /etc/ssh/ssh_host_ed25519_key.pub)"

cat <<OUT

Chave do GitHub Actions instalada (só roda o deploy). Cadastre estes 3 secrets no GitHub
(repositório → Settings → Secrets and variables → Actions → New repository secret):

----- DEPLOY_HOST -----
$ip

----- DEPLOY_KNOWN_HOSTS -----
$ip $host_key

----- DEPLOY_SSH_KEY (copie TODAS as linhas, inclusive BEGIN e END) -----
$(cat "$work/key")
-----

A chave privada acima não fica salva na VM: se perder, rode este script de novo.
OUT
