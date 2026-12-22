#!/usr/bin/env bash
# Builds, deploys and configures Onpar on testnet.
# Usage: scripts/deploy.sh [identity]   (identity defaults to "onpar-admin")
set -euo pipefail
cd "$(dirname "$0")/.."
CONFIG=app/src/config/testnet.json   # the app reads the same file
cfg() { jq -r "$1" "$CONFIG"; }

ADMIN="${1:-onpar-admin}"
NET=(--network testnet)

if ! stellar keys address "$ADMIN" >/dev/null 2>&1; then
  stellar keys generate "$ADMIN" "${NET[@]}" --fund
fi

stellar contract build
ID=$(stellar contract deploy --wasm target/wasm32v1-none/release/onpar.wasm \
  --source "$ADMIN" "${NET[@]}" -- \
  --admin "$ADMIN" --guard "$(jq -c .guard "$CONFIG")")
echo "Onpar deployed: $ID"

call() { stellar contract invoke --id "$ID" --source "$ADMIN" "${NET[@]}" -- "$@" >/dev/null; }

# Reflector prices each token as Other(symbol), in USD.
for symbol in $(cfg '.tokens[].symbol'); do
  call set_feed --token "$(cfg ".tokens[] | select(.symbol == \"$symbol\") | .contract")" \
    --oracle "$(cfg .oracle)" --asset "{\"Other\":\"$symbol\"}"
done
cfg '.venues[] | "\(.address) \(.kind)"' | while read -r venue kind; do
  call set_venue --venue "$venue" --kind "\"$kind\""
done

echo "Configured feeds and venues."
# Point the app at the new contract.
jq --arg id "$ID" '.contract = $id' "$CONFIG" > "$CONFIG.tmp" && mv "$CONFIG.tmp" "$CONFIG"
echo "Wrote the contract ID to $CONFIG"
echo "Code and instance start with the network's minimum lifetime. To keep them longer:"
echo "  scripts/extend.sh $ID $ADMIN [days]"
