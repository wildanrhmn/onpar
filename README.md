# Onpar

A merchant bills in their own currency. The customer pays with whatever they hold. Before any swap runs, Onpar prices the route against an independent market rate and refuses it if it asks more than 1% above that rate.

The check runs inside the contract that settles the payment, so no app, wallet or exchange can skip it.

## Why

Stellar has more than one place to swap, and a thin pool can quote far from the going rate. A payment that takes the quote as given pays the difference, and nothing in the payment shows it.

On 22 Dec 2026, a read-only check of Stellar mainnet (`npm run check:mainnet`) priced 1,000 USDC paid with XLM at:

| Route | Asked | Against Reflector's price |
| --- | --- | --- |
| Aquarius, concentrated pool | 9,061.14 XLM | +0.22% |
| Aquarius, constant-product pool | 9,067.70 XLM | +0.29% |
| Soroswap | 101,721.33 XLM | 11× market |

Onpar would pay through the first route and refuse the third. Run the check yourself to see today's numbers.

## What the contract guarantees

- **Exact amount:** the merchant receives the amount on the invoice, whichever route the payer takes.
- **Payer's ceiling:** the payer signs a maximum, and the swap may use only the quote that passed the check. Anything unused is refunded in the same transaction.
- **Price check:** a route priced more than `max_deviation_bps` (100, so 1%) above the fair amount is refused with `PriceGuard`. The fair amount comes from a [Reflector](https://reflector.network) price feed.
- **Fresh prices only:** if a price is older than `max_price_age` (900 s), the payment stops with `StalePrice`.
- **No custody:** Onpar keeps nothing. Each payment settles in one transaction.
- **Supported exchanges:** Soroswap (router) and Aquarius pools. The admin can add or remove exchanges, and every such change is published as an event.

## Deployed

| | |
| --- | --- |
| Network | Stellar testnet |
| Contract | [`CCGLRK4HCQFORETXOP5BJU52PYYSMPCDTXARJKN6JVAH77ZYJ4KBAQOL`](https://stellar.expert/explorer/testnet/contract/CCGLRK4HCQFORETXOP5BJU52PYYSMPCDTXARJKN6JVAH77ZYJ4KBAQOL) |
| WASM hash | `8f44d25332ed42755e16be84d76f4bfa04850215c6728df3f1c20cd982a162cb` (rebuild with the pinned toolchain to reproduce it) |
| Invoice created | [`4bce65f8…`](https://stellar.expert/explorer/testnet/tx/4bce65f83dcde9f73934e190cb335ab74cf5ce0c863038f6e65db23bf817b342) |
| Invoice paid | [`c0b87cb3…`](https://stellar.expert/explorer/testnet/tx/c0b87cb3bd3ce925052ce2bed9c3a01329040ce5fb3119eec73c56e9a5e35027) |

Every address the app and the deploy script use lives in one file, [`app/src/config/testnet.json`](app/src/config/testnet.json). The mainnet addresses for the read-only check are in [`app/src/config/mainnet.ts`](app/src/config/mainnet.ts).

## How to run

You need:
- Rust. [`rust-toolchain.toml`](rust-toolchain.toml) pins 1.98.0 and the `wasm32v1-none` target, and rustup installs them for you.
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x.
- Node 22.18 or later.
- `jq`, used by the deploy script.

**Run the app against the deployed contract**

```bash
cd app
npm ci
npm run dev            # http://localhost:5173
```

Then:
1. Open `/links`, press **Connect wallet**, and choose **Demo wallet**. It's a testnet key kept in your browser and funded by friendbot. Freighter and other Stellar wallets work too.
2. Use **Add demo USDC** from the wallet menu.
3. Create a payment link, open it, and pay it.

The landing page at `/` prices live mainnet routes. It only reads from mainnet; nothing is signed or sent.

**Test**

```bash
cargo test             # contract: 25 tests, including the guard, settlement and rent behaviour
cd app && npm test     # app: guard maths mirrored from the contract, formatting, invoices, messages
```

**Check mainnet routes (read-only)**

```bash
cd app
npm run check:mainnet          # 10, 100 and 1000 of each currency
npm run check:mainnet 250      # or any amounts you like
```

**Deploy your own**

```bash
scripts/deploy.sh                    # builds, deploys and configures feeds and exchanges from testnet.json
scripts/extend.sh <contract-id> onpar-admin 30   # optional: pay rent for 30 more days
scripts/bindings.sh                  # regenerate the app's typed client after changing the contract
```

Put the new contract ID in `app/src/config/testnet.json`, or set `VITE_ONPAR_CONTRACT` in `app/.env.local`.

## Layout

```
contracts/onpar/src/
  lib.rs          entry points: invoices, quote, pay, admin
  guard.rs        fair price and deviation, overflow-checked
  venue.rs        Soroswap and Aquarius adapters
  storage.rs      records and their rent
  events.rs       events for payments and every config change
  test.rs         tests with mock oracle, router and pool
app/src/
  config/         testnet.json (single source), mainnet.ts
  contract/       generated client (scripts/bindings.sh)
  lib/            pure logic and chain calls: guard maths, invoices, formatting, errors
  hooks/          React hooks: wallet, invoice, quotes, live route checks
  pages/          payment links, checkout and receipt
  landing/        the public page and its live par scale
scripts/          deploy, extend rent, regenerate bindings
```

## Limits, plainly

- **Testnet only.** The contract is deployed on testnet. Mainnet is read, never written.
- **Testnet swaps get refused.** The testnet USDC/EURC pools are far from real prices, so on testnet the guard refuses most swap routes. That's the guard working. Paying in the invoice's own currency always works.
- **Three tokens.** Prices come from one Reflector feed and cover USDC, EURC and XLM. Adding a token needs a feed for it.
- **1% limit.** The 1% allowance applies to every route. The contract caps what an admin can set at 20%.
- **Rent.** Invoices and payments are kept for 30 days after their last use. Contract code rent is paid by the operator (`scripts/extend.sh`).

## Licence

[MIT](LICENSE)
