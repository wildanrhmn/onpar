# Onpar

A merchant bills in their own currency. The customer pays with whatever they hold. Before any swap runs, Onpar prices the route against an independent market rate and refuses it if it asks more than 1% above that rate.

The check runs inside the contract that settles the payment, so no app, wallet or exchange can skip it.

**Live:** [onpar-xlm.vercel.app](https://onpar-xlm.vercel.app) (contract on Stellar testnet; the landing page reads live mainnet prices)

## Why

Stellar has more than one place to swap, and a thin pool can quote far from the going rate. A payment that takes the quote as given pays the difference, and nothing in the payment shows it.

On 28 Dec 2026 at 08:35 UTC, a read-only check of Stellar mainnet (`npm run check:mainnet 1000`) priced four payments of 1,000 against Reflector's price:

| Payment | Soroswap | Best Aquarius pool |
| --- | --- | --- |
| USDC, paid with EURC | +15.15%, refused | +0.43% |
| USDC, paid with XLM | +1,033% (11× market), refused | +0.07% |
| EURC, paid with USDC | +15.41%, refused | +0.21% |
| EURC, paid with XLM | +1.10%, refused | no liquidity at this size |

Six routes were fair and four were refused. For 1,000 USDC paid with XLM, Soroswap asked 102,852.91 XLM where the fair amount was 9,074.25. The landing page runs the same check live in the browser, and falls back to a recording from 22 Dec if mainnet can't be reached. Run the check yourself to see today's numbers.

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
| App | [onpar-xlm.vercel.app](https://onpar-xlm.vercel.app) |

Transactions from one merchant and one payer on testnet, 28 Dec 2026:

| What happened | Transaction |
| --- | --- |
| Merchant creates invoice 22, 25 USDC | [`2216974b…`](https://stellar.expert/explorer/testnet/tx/2216974b4cc127dde18e5d141c8a799e18517e7b380c69afc66cc2b49dc4b9c5) |
| Payer pays it with XLM, swapped through Aquarius | [`c3732272…`](https://stellar.expert/explorer/testnet/tx/c37322725f11fbdecfdf249991b7cf4c2a6b9a6f5b9a7bf088267e884e03f433) |
| Payer pays invoice 23 directly in USDC | [`0c3888a7…`](https://stellar.expert/explorer/testnet/tx/0c3888a75c3b7d86e9266722f727236a85e871dfcc81b418196ad2876fa9473f) |
| Merchant cancels invoice 21 | [`3e228099…`](https://stellar.expert/explorer/testnet/tx/3e228099316d93d632d9a7724eda93031ffc43872459f51a8e1a55d7e0a6a8f0) |

A refused payment never reaches the ledger: its simulation fails with `Error(Contract, #8)` (`PriceGuard`). To see one, open [invoice 19](https://onpar-xlm.vercel.app/pay/19) (5 XLM) and pay with USDC: both testnet routes ask about 3.5× the fair amount, and both are refused.

Every address the app and the deploy script use lives in one file, [`app/src/config/testnet.json`](app/src/config/testnet.json). The mainnet addresses for the read-only check are in [`app/src/config/mainnet.ts`](app/src/config/mainnet.ts).

## How to run

**Try it live**

1. Open [onpar-xlm.vercel.app/links](https://onpar-xlm.vercel.app/links), press **Connect wallet**, and choose **Demo wallet**. It's a testnet key kept in your browser and funded by friendbot. Freighter and other Stellar wallets work too.
2. Use **Add demo USDC** from the wallet menu.
3. Create a payment link, open it, and pay it with XLM. The receipt shows the route, the fair price and what came back to you, and the link shows as paid in your list.

To run it yourself, you need:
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

Then follow the same three steps at `http://localhost:5173/links`.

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
  landing/        the public page: live mainnet route check and the product walkthrough
scripts/          deploy, extend rent, regenerate bindings
```

## Limits, plainly

- **Testnet only.** The contract is deployed on testnet. Mainnet is read, never written.
- **Testnet prices aren't real.** Testnet pools are far from Reflector's prices. Paying a USDC invoice with XLM comes in about 70% under the fair amount, so it passes (the guard only refuses paying more). Paying an XLM invoice with USDC asks about 3.5× and is refused. EURC has little testnet liquidity. The mainnet check above shows real-world numbers. Paying in the invoice's own currency always works.
- **Three tokens.** Prices come from one Reflector feed and cover USDC, EURC and XLM. Adding a token needs a feed for it.
- **1% limit.** The 1% allowance applies to every route. The contract caps what an admin can set at 20%.
- **Rent.** Invoices and payments are kept for 30 days after their last use. Contract code rent is paid by the operator (`scripts/extend.sh`).

## Licence

[MIT](LICENSE)
