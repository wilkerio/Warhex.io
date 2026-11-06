#!/usr/bin/env bash
# Publica o cliente no VPS e avisa quem está jogando (contagem 5-4-3-2-1 e recarrega).
# Uso (na raiz do repo):  bash scripts/deploy-client.sh [--no-build]
set -euo pipefail
KEY="${WARHEX_SSH_KEY:-$HOME/.ssh/id_ed25519_warhex}"
HOST="${WARHEX_HOST:-root@187.41.115.100}"
DEST=/opt/warhex/app/client
cd "$(dirname "$0")/../client"
[ "${1:-}" = "--no-build" ] || npx webpack
V="$(date +%Y-%m-%d-%H%M%S)"
sed -i -E "s#dist/index\.js\?v=[^\"']+#dist/index.js?v=$V#; s#href=\"style\.css(\?v=[^\"]*)?\"#href=\"style.css?v=$V\"#" index.html
scp -i "$KEY" dist/index.js index.html style.css "$HOST:/tmp/"
# version.json vai por último: é ele que dispara a contagem nos jogadores conectados.
echo "{\"v\":\"$V\"}" > version.json
scp -i "$KEY" version.json "$HOST:/tmp/version.json"
ssh -i "$KEY" "$HOST" "cd $DEST && cp /tmp/index.js dist/index.js && cp /tmp/index.html index.html && cp /tmp/style.css style.css && cp /tmp/version.json version.json && chown warhex: dist/index.js index.html style.css version.json"
echo "publicado: $V"
