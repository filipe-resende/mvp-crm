#!/usr/bin/env bash
# Publica uma versão: baixa o código do GitHub, reconstrói as imagens e sobe os containers de produção.
#   bash deploy/deploy.sh             # publica a main
#   bash deploy/deploy.sh v1.2.0      # publica uma tag (ou outra branch)
#   bash deploy/deploy.sh --no-pull   # só build + up, com o código que já está na VM
# O GitHub Actions chama este script pelo deploy/ci-deploy.sh (ver deploy/README.md, "Publicar uma release").
set -euo pipefail

main() {
  local ref="main" pull=true
  for arg in "$@"; do
    case "$arg" in
      --no-pull) pull=false ;;
      *) ref="$arg" ;;
    esac
  done

  if [[ ! "$ref" =~ ^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$ || "$ref" == *..* ]]; then
    echo "Versão inválida: '$ref' (use uma tag como v1.2.0 ou uma branch)." >&2
    exit 2
  fi

  cd "$(dirname "${BASH_SOURCE[0]}")/.."

  [[ -f .env ]] || { echo "Falta o .env na raiz (modelo: deploy/.env.example)." >&2; exit 1; }
  [[ -f deploy/certs/origin.pem && -f deploy/certs/origin.key ]] \
    || { echo "Falta o certificado de origem da Cloudflare em deploy/certs/ (origin.pem e origin.key)." >&2; exit 1; }

  if $pull; then
    echo "==> Baixando '$ref' do GitHub"
    git fetch --tags --prune --force origin
    local target
    if git rev-parse -q --verify "refs/tags/$ref^{commit}" >/dev/null; then
      target="refs/tags/$ref"
    elif git rev-parse -q --verify "refs/remotes/origin/$ref^{commit}" >/dev/null; then
      target="origin/$ref"
    else
      echo "Tag ou branch '$ref' não encontrada no GitHub." >&2
      exit 1
    fi
    # Checkout desanexado da versão pedida. O .env, os certificados e os segredos não são versionados e ficam.
    git -c advice.detachedHead=false checkout --force --detach "$target"
  fi
  echo "==> Versão: $(git describe --tags --always) ($(git log -1 --format='%h %s'))"

  echo "==> Imagens atualizadas (correções de segurança do SQL Server, Caddy, .NET, Node e nginx)"
  docker compose -f docker-compose.prod.yml pull --ignore-buildable
  docker compose -f docker-compose.prod.yml build --pull

  echo "==> Subida"
  docker compose -f docker-compose.prod.yml up -d --remove-orphans

  echo "==> Limpando imagens antigas"
  docker image prune -f >/dev/null

  docker compose -f docker-compose.prod.yml ps
  echo
  echo "Logs da API: docker compose -f docker-compose.prod.yml logs -f api"
}

# Tudo dentro de main(): o bash lê a função inteira antes de rodar, então o checkout pode trocar este arquivo sem
# atrapalhar a execução.
main "$@"; exit $?
