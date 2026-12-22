#!/usr/bin/env bash
# Builds, deploys and configures Onpar on testnet.
# Usage: scripts/deploy.sh [identity]   (identity defaults to "onpar-admin")
set -euo pipefail
cd "$(dirname "$0")/.."
source scripts/testnet.env

ADMIN="${1:-onpar-admin}"
NET=(--network testnet)

if ! stellar keys address "$ADMIN" >/dev/null 2>&1; then
  stellar keys generate "$ADMIN" "${NET[@]}" --fund
fi

stellar contract build
ID=$(stellar contract deploy --wasm target/wasm32v1-none/release/onpar.wasm \
  --source "$ADMIN" "${NET[@]}" -- \
  --admin "$ADMIN" --guard "{\"max_deviation_bps\":$MAX_DEVIATION_BPS,\"max_price_age\":$MAX_PRICE_AGE}")
echo "Onpar deployed: $ID"

call() { stellar contract invoke --id "$ID" --source "$ADMIN" "${NET[@]}" -- "$@" >/dev/null; }

call set_feed --token "$USDC" --oracle "$REFLECTOR_CEX" --asset '{"Other":"USDC"}'
call set_feed --token "$EURC" --oracle "$REFLECTOR_CEX" --asset '{"Other":"EURC"}'
call set_feed --token "$XLM" --oracle "$REFLECTOR_CEX" --asset '{"Other":"XLM"}'
call set_venue --venue "$SOROSWAP_ROUTER" --kind '"Soroswap"'
for pool in $AQUARIUS_POOLS; do
  call set_venue --venue "$pool" --kind '"Aquarius"'
done

echo "Configured feeds and venues."
echo "ONPAR_CONTRACT=$ID"
echo "Code and instance start with the network's minimum lifetime. To keep them longer:"
echo "  scripts/extend.sh $ID $ADMIN [days]"
