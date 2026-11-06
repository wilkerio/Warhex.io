#!/usr/bin/env bash
# Liga o banco para os bots aprenderem de forma permanente. RODE VOCÊ, no seu PC (Git Bash):
#   bash scripts/set-bot-db.sh
# Ele pede a string de conexão sem mostrar na tela, grava só no VPS (/opt/warhex/game.env) e reinicia o servidor do jogo.
# A string fica no painel do Supabase: Project Settings > Database > Connection string > "Session pooler" (URI).
# Troque [YOUR-PASSWORD] pela senha do banco. Nada disso passa pelo chat nem pelo git.
set -euo pipefail
KEY="${WARHEX_SSH_KEY:-$HOME/.ssh/id_ed25519_warhex}"
HOST="${WARHEX_HOST:-root@187.41.115.100}"
read -r -s -p "Cole a string de conexão (postgresql://...): " URL; echo
case "$URL" in postgresql://*|postgres://*) ;; *) echo "Não parece uma string postgresql://"; exit 1;; esac
printf '%s' "$URL" | ssh -i "$KEY" "$HOST" '
  read -r URL
  grep -v "^BOT_DB_URL=" /opt/warhex/game.env > /tmp/game.env.new
  printf "BOT_DB_URL=%s\n" "$URL" >> /tmp/game.env.new
  install -m 600 -o warhex -g warhex /tmp/game.env.new /opt/warhex/game.env && rm /tmp/game.env.new
  systemctl restart warhex-game@9090 warhex-game@9091
  sleep 15
  journalctl -u warhex-game@9090 -n 80 --no-pager | grep -i "bot db" | tail -3
'
echo "Pronto. Se não aparecer 'bot db unavailable', o banco está ligado."
