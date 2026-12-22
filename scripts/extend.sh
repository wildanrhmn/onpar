#!/usr/bin/env bash
# Keeps the contract instance and its WASM code alive for longer (operator-paid rent).
# Usage: scripts/extend.sh <contract-id> [identity] [days, default 30]
# Testnet rent swings a lot (30 days of code cost ~21k test XLM in Dec 2026), so check the fee it prints.
set -euo pipefail
cd "$(dirname "$0")/.."
ID="$1"
SOURCE="${2:-onpar-admin}"
LEDGERS=$(( ${3:-30} * 17280 )) # ledgers close every ~5 s

stellar contract extend --id "$ID" --ledgers-to-extend "$LEDGERS" --durability persistent \
  --source "$SOURCE" --network testnet
stellar contract extend --wasm target/wasm32v1-none/release/onpar.wasm --ledgers-to-extend "$LEDGERS" \
  --durability persistent --source "$SOURCE" --network testnet
