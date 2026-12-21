#!/usr/bin/env bash
# Keeps the contract instance and its WASM code alive for ~90 days (operator-paid rent).
# Usage: scripts/extend.sh <contract-id> [identity]
set -euo pipefail
cd "$(dirname "$0")/.."
ID="$1"
SOURCE="${2:-tender-admin}"
LEDGERS=1555200 # 90 days at ~5 s per ledger

stellar contract extend --id "$ID" --ledgers-to-extend "$LEDGERS" --durability persistent \
  --source "$SOURCE" --network testnet
stellar contract extend --wasm target/wasm32v1-none/release/tender.wasm --ledgers-to-extend "$LEDGERS" \
  --durability persistent --source "$SOURCE" --network testnet
