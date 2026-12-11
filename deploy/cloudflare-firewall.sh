#!/usr/bin/env bash
# Deixa só a Cloudflare chegar à porta 443 da VM, em qualquer provedor (Hostinger, Hetzner...), sem depender do
# firewall do painel. Rode como root; o setup-vm.sh instala este script como serviço do systemd (na subida da VM, a cada
# reinício do Docker e uma vez por dia, para pegar mudanças na lista de IPs da Cloudflare).
#   sudo bash deploy/cloudflare-firewall.sh            # aplica (ou reaplica) as regras
#   sudo bash deploy/cloudflare-firewall.sh --status   # mostra as regras atuais
#
# Por que no iptables e não no ufw: o Docker publica o 443 por DNAT, e esse tráfego passa pela chain FORWARD, que o ufw
# não controla. A Docker reserva a chain DOCKER-USER para isso (ela nunca é apagada pelo Docker). O IPv6 sem rede IPv6
# no compose chega pelo docker-proxy (chain INPUT), por isso a mesma regra também é ligada no INPUT.
#
# Regras: chain própria MVP-CF com um RETURN por faixa da Cloudflare e DROP no fim. Ela é recriada de uma vez
# (iptables-restore), sem janela com a porta aberta. Se a lista não puder ser baixada, usa a última salva em
# /etc/mvp-crm/; sem nenhuma lista, falha sem mexer no que já existe.
set -euo pipefail

CHAIN="MVP-CF"
PORT=443
CACHE_DIR="/etc/mvp-crm"

die() { echo "cloudflare-firewall: $*" >&2; exit 1; }

# Baixa a lista (ips-v4 ou ips-v6), valida e guarda no cache; sem rede, devolve a lista do cache.
fetch_ranges() {
  local family="$1" pattern="$2" cache="$CACHE_DIR/cloudflare-$1.txt" tmp
  tmp="$(mktemp)"
  if curl -fsS --max-time 20 --retry 2 "https://www.cloudflare.com/ips-$family" -o "$tmp" \
      && tr -d '\r' <"$tmp" | grep -v '^[[:space:]]*$' >"$tmp.clean" \
      && [[ -s "$tmp.clean" ]] && ! grep -Evq "$pattern" "$tmp.clean"; then
    install -m 644 "$tmp.clean" "$cache"
  else
    echo "cloudflare-firewall: não foi possível baixar a lista $family; usando a última salva." >&2
  fi
  rm -f "$tmp" "$tmp.clean"
  [[ -s "$cache" ]] || die "sem lista $family da Cloudflare (nem baixada, nem salva em $cache)."
  cat "$cache"
}

# Recria a chain com as faixas, de forma atômica, e garante os desvios para ela no INPUT e no DOCKER-USER.
apply() {
  local cmd="$1" ranges="$2"
  {
    echo "*filter"
    echo ":$CHAIN - [0:0]"
    while read -r range; do echo "-A $CHAIN -s $range -j RETURN"; done <<<"$ranges"
    echo "-A $CHAIN -j DROP"
    echo "COMMIT"
  } | "$cmd-restore" --noflush

  # Conexões que chegam à porta 443 do próprio host (docker-proxy; no IPv4 o DNAT desvia antes, mas fica coberto).
  "$cmd" -C INPUT -p tcp --dport "$PORT" ! -i lo -j "$CHAIN" 2>/dev/null \
    || "$cmd" -I INPUT 1 -p tcp --dport "$PORT" ! -i lo -j "$CHAIN"

  # Conexões publicadas pelo Docker (DNAT para o Caddy). Só as que entram: a saída dos containers para HTTPS externo
  # (Google, Meta) não passou por DNAT e não é afetada.
  if "$cmd" -n -L DOCKER-USER >/dev/null 2>&1; then
    local match=(-p tcp -m conntrack --ctstate DNAT --ctorigdstport "$PORT" --ctdir ORIGINAL -j "$CHAIN")
    "$cmd" -C DOCKER-USER "${match[@]}" 2>/dev/null || "$cmd" -I DOCKER-USER 1 "${match[@]}"
  elif [[ "$cmd" == iptables ]]; then
    die "chain DOCKER-USER não existe: o Docker está rodando?"
  fi
}

status() {
  for cmd in iptables ip6tables; do
    echo "== $cmd"
    "$cmd" -n -L "$CHAIN" --line-numbers 2>/dev/null || echo "(chain $CHAIN não existe)"
    "$cmd" -n -L INPUT 2>/dev/null | grep -F "$CHAIN" || true
    "$cmd" -n -L DOCKER-USER 2>/dev/null | grep -F "$CHAIN" || true
  done
}

main() {
  [[ $EUID -eq 0 ]] || die "rode como root (sudo)."
  if [[ "${1:-}" == "--status" ]]; then status; return; fi

  mkdir -p "$CACHE_DIR"
  local v4 v6
  v4="$(fetch_ranges v4 '^[0-9]{1,3}(\.[0-9]{1,3}){3}/[0-9]{1,2}$')"
  v6="$(fetch_ranges v6 '^[0-9a-fA-F:]+/[0-9]{1,3}$')"

  apply iptables "$v4"
  if command -v ip6tables >/dev/null; then apply ip6tables "$v6"; fi

  echo "cloudflare-firewall: porta $PORT liberada só para a Cloudflare ($(wc -l <<<"$v4") faixas IPv4, $(wc -l <<<"$v6") IPv6)."
}

main "$@"
