<p align="center">
  <img src="app/public/favicon.svg" width="72" height="72" alt="Onpar" />
</p>

<h1 align="center">Onpar</h1>

<p align="center"><b>Bill in your currency. Get exactly that.</b></p>

<p align="center">
  The customer pays with whatever they hold. Before any swap runs, Onpar prices the route against an independent market rate<br/>
  and refuses it if it asks <b>more than 1% above that rate</b>. The check lives in the contract that settles the payment.
</p>

<p align="center">
  <code>1%</code> max over market · <code>1</code> transaction per payment · <code>0</code> funds held · <code>2</code> exchanges compared · live on testnet
</p>

<p align="center">
  <a href="https://onpar-xlm.vercel.app">Live app</a> ·
  <a href="https://youtu.be/TE3xfbPYwao">Demo video</a> ·
  <a href="https://onpar-xlm.vercel.app/links">Make a payment link</a> ·
  <a href="https://onpar-xlm.vercel.app/pay/19">See a refusal</a> ·
  <a href="#proven-on-testnet">Testnet transactions</a> ·
  <a href="#how-to-run">How to run</a>
</p>

---

Stellar has more than one place to swap, and a thin pool can quote far from the going rate. A
payment that takes the quote as given pays the difference, and nothing in the payment shows it.
On 28 Dec 2026, Soroswap asked **102,852.91 XLM** for a 1,000 USDC payment that was worth
**9,074.25 XLM**: eleven times the market price. The best Aquarius pool asked 0.07% over.

Onpar checks every route before it runs. A read-only check of Stellar mainnet
(`npm run check:mainnet 1000`, 28 Dec 2026, 08:35 UTC) priced four payments of 1,000 against
Reflector:

| Payment | Soroswap | Best Aquarius pool |
| --- | --- | --- |
| **USDC**, paid with EURC | +15.15%, refused | +0.43% |
| **USDC**, paid with XLM | +1,033% (11× market), refused | +0.07% |
| **EURC**, paid with USDC | +15.41%, refused | +0.21% |
| **EURC**, paid with XLM | +1.10%, refused | no liquidity at this size |

Six routes were fair and four were refused. The landing page runs the same check live in the
browser, and falls back to a recording from 22 Dec if mainnet can't be reached.

## Who it's for

- **Merchants and freelancers** who bill in USDC or EURC and don't want to care what their
  customer holds. Make a payment link, share it, and receive exactly the amount on it.
- **Customers.** Pay with XLM, USDC or EURC. Onpar compares every exchange, picks the cheapest
  fair one, and refuses the rest before anything is signed.
- **Wallets and apps** that move money across currencies. `quote` and `pay` are public contract
  calls. Any app that pays through them gets the same check, and no app can skip it.

## What's new here

- **The price check is part of settlement.** It isn't a warning in the interface. `pay` refuses a
  route priced over the limit with `PriceGuard`, so a route that fails can't run from any app.
- **Exact out, with the change back.** The payer signs a ceiling a little above the quote. The
  swap may use only the quoted amount, the merchant gets exactly the invoice, and whatever is
  left goes back to the payer, all in one transaction.
- **Every exchange, one yardstick.** Soroswap's router and Aquarius pools are quoted side by side
  and measured against the same Reflector price, so the comparison is fair across venues.
- **One-sided on purpose.** Only paying *too much* is refused. A route that comes in under the
  market price is the payer's gain, so it is allowed.

## How it works

```mermaid
sequenceDiagram
  autonumber
  participant M as Merchant
  participant P as Payer
  participant O as Onpar contract
  participant R as Reflector
  participant V as Soroswap / Aquarius
  M->>O: create_invoice(25 USDC)
  O-->>M: payment link /pay/22
  P->>O: quote(22, XLM, each exchange)
  O->>R: USD price of USDC and XLM
  O->>V: XLM needed for 25 USDC
  O-->>P: amount, fair amount, % over market, within limit?
  P->>O: pay(22, XLM, cheapest fair route, ceiling)
  Note over O: check the route again, refuse with PriceGuard if over 1%
  O->>V: swap for exactly 25 USDC
  O->>M: 25 USDC
  O->>P: unused XLM back
```

**The fair amount** is what the invoice is worth in the payer's token at Reflector's USD prices,
rounded up. A route's deviation is `(quote − fair) / fair`. Anything above `max_deviation_bps`
(100, so 1%) is refused.

**Prices must be fresh.** A Reflector price older than `max_price_age` (900 s) stops the payment
with `StalePrice`, and a price stamped in the future is rejected as bad data.

**The invoice closes before any external call,** so a swap can't re-enter and pay it twice.

## What the contract guarantees

- **Exact amount:** the merchant receives the amount on the invoice, whichever route the payer takes.
- **Payer's ceiling:** the payer signs a maximum, and the swap may use only the quote that passed
  the check. Anything unused is refunded in the same transaction.
- **Price check:** a route more than `max_deviation_bps` above the fair amount is refused with
  `PriceGuard`. The admin can't set the limit above 20%.
- **Fresh prices only:** older than `max_price_age` stops with `StalePrice`.
- **No custody:** Onpar keeps nothing. Each payment settles in one transaction.
- **Every change is public:** adding or removing an exchange or a price feed, changing the limit or
  the admin, each publishes an event.

## Proven on testnet

| | |
| --- | --- |
| Network | Stellar testnet |
| Contract | [`CCGLRK4HCQFORETXOP5BJU52PYYSMPCDTXARJKN6JVAH77ZYJ4KBAQOL`](https://stellar.expert/explorer/testnet/contract/CCGLRK4HCQFORETXOP5BJU52PYYSMPCDTXARJKN6JVAH77ZYJ4KBAQOL) |
| WASM hash | `8f44d25332ed42755e16be84d76f4bfa04850215c6728df3f1c20cd982a162cb` (rebuild with the pinned toolchain to reproduce it) |
| App | [onpar-xlm.vercel.app](https://onpar-xlm.vercel.app) |

Transactions made through the app on 28 Dec 2026. The first was signed in a real browser wallet
(Varial), as in the [demo video](https://youtu.be/TE3xfbPYwao); the rest used the app's demo wallet.

| What happened | Transaction |
| --- | --- |
| Payer pays invoice 29 (25 USDC) with XLM from a browser wallet, swapped through Aquarius, change refunded | [`2c93ff92…0bf4`](https://stellar.expert/explorer/testnet/tx/2c93ff92ae62b8d04a26e645de20f5dc9b452f736cbd05bfc0d888137ead0bf4) |
| Merchant creates invoice 22, 25 USDC | [`2216974b…c9c5`](https://stellar.expert/explorer/testnet/tx/2216974b4cc127dde18e5d141c8a799e18517e7b380c69afc66cc2b49dc4b9c5) |
| Payer pays it with XLM, swapped through Aquarius | [`c3732272…f433`](https://stellar.expert/explorer/testnet/tx/c37322725f11fbdecfdf249991b7cf4c2a6b9a6f5b9a7bf088267e884e03f433) |
| Payer pays invoice 23 directly in USDC | [`0c3888a7…473f`](https://stellar.expert/explorer/testnet/tx/0c3888a75c3b7d86e9266722f727236a85e871dfcc81b418196ad2876fa9473f) |
| Merchant cancels invoice 21 | [`3e228099…a8f0`](https://stellar.expert/explorer/testnet/tx/3e228099316d93d632d9a7724eda93031ffc43872459f51a8e1a55d7e0a6a8f0) |

A refused payment never reaches the ledger: its simulation fails with `Error(Contract, #8)`
(`PriceGuard`). To see one, open [invoice 19](https://onpar-xlm.vercel.app/pay/19) (5 XLM) and
pay with USDC. Both testnet routes ask about 3.5× the fair amount, and both are refused.

## What's real, and what isn't yet

- **The mainnet prices are real.** The landing page and `npm run check:mainnet` read live
  Soroswap, Aquarius and Reflector prices on mainnet. They only read; nothing is signed or sent.
- **Payments run on testnet only.** The contract hasn't been deployed to mainnet. The contract
  calls and the code path are the same.
- **Testnet prices aren't real.** Testnet pools are far from Reflector's prices. Paying a USDC
  invoice with XLM comes in about 70% under the fair amount, so it passes (only paying more is
  refused). Paying an XLM invoice with USDC asks about 3.5× and is refused. EURC has little
  testnet liquidity. Paying in the invoice's own currency always works.
- **The demo wallet is a burner.** It's a testnet key kept in your browser and funded by
  friendbot. Freighter and other Stellar wallets work through Stellar Wallets Kit.
- **Three tokens.** Prices come from one Reflector feed and cover USDC, EURC and XLM. Adding a
  token needs a feed for it.
- **Rent.** Invoices and payments are kept for 30 days after their last use. Contract code rent is
  paid by the operator (`scripts/extend.sh`).

## Where to look in the code

| What | Where |
| --- | --- |
| Paying an invoice: check, close, settle, record | [`lib.rs#L188-L246`](contracts/onpar/src/lib.rs#L188-L246), `pay` |
| The refusal | [`lib.rs#L202-L204`](contracts/onpar/src/lib.rs#L202-L204), `PriceGuard` |
| Quoting a route against the market | [`lib.rs#L300-L335`](contracts/onpar/src/lib.rs#L300-L335), `build_quote` |
| Exact out, refund the rest | [`lib.rs#L341-L377`](contracts/onpar/src/lib.rs#L341-L377), `swap_and_settle` |
| Reflector price, freshness checks | [`guard.rs#L10-L27`](contracts/onpar/src/guard.rs#L10-L27), `usd_price` |
| Fair amount and the 1% limit, overflow-checked | [`guard.rs#L45-L79`](contracts/onpar/src/guard.rs#L45-L79), `fair_amount_in`, `within` |
| Soroswap and Aquarius adapters | [`venue.rs`](contracts/onpar/src/venue.rs), `quote_in`, `swap_exact_out` |
| The 20% cap on the limit | [`lib.rs#L279-L287`](contracts/onpar/src/lib.rs#L279-L287), `check_guard` |
| The app: quote every route, pick the cheapest fair one, pay | [`onpar.ts#L110-L163`](app/src/lib/onpar.ts#L110-L163) |
| The live mainnet check | [`market.ts`](app/src/lib/market.ts), `checkRoutes` |
| Contract errors, said plainly | [`messages.ts`](app/src/lib/messages.ts), `explain` |

## Architecture

A static React app and one Soroban contract. The app talks to Soroban RPC directly, with no
backend, and signs through Stellar Wallets Kit.

```mermaid
flowchart TB
  user([Any Stellar wallet])

  subgraph app ["Onpar app · your browser"]
    ui["pages/<br/>landing · payment links · checkout"] --> lib["lib/<br/>quotes · pay · guard maths"]
  end

  subgraph testnet ["Stellar testnet"]
    c["Onpar contract<br/>invoices · quote · pay"]
    rt[("Reflector")]
    ven["Soroswap router<br/>Aquarius pools"]
    c --> rt
    c <--> ven
  end

  subgraph mainnet ["Stellar mainnet · read only"]
    mk["Reflector · Soroswap · Aquarius"]
  end

  ui <--> user
  lib <--> c
  lib -. live route check .-> mk
```

## How to run

**Try it live**

1. Open [onpar-xlm.vercel.app/links](https://onpar-xlm.vercel.app/links), press **Connect wallet**,
   and choose **Demo wallet**. Freighter and other Stellar wallets work too.
2. Use **Add demo USDC** from the wallet menu.
3. Create a payment link, open it, and pay it with XLM. The receipt shows the route, the fair price
   and what came back to you, and the link shows as paid in your list.

**Run it yourself.** You need:

- Rust. [`rust-toolchain.toml`](rust-toolchain.toml) pins 1.98.0 and the `wasm32v1-none` target,
  and rustup installs them for you.
- [Stellar CLI](https://developers.stellar.org/docs/tools/cli) 30.x.
- Node 22.18 or later.
- `jq`, used by the deploy script.

No keys or environment variables are needed to run the app against the deployed contract:

```bash
cd app
npm ci
npm run dev            # then open http://localhost:5173/links
```

Checks:

```bash
cargo test                     # contract: 25 tests, including the guard, settlement and rent
cd app && npm test             # app: 38 tests, guard maths mirrored from the contract, formatting, invoices
npm run lint
npm run build
npm run check:mainnet          # read-only mainnet check: 10, 100 and 1000 of each currency
npm run check:mainnet 250      # or any amounts you like
```

**Deploy your own**

```bash
scripts/deploy.sh                                # builds, deploys, configures feeds and exchanges from testnet.json
scripts/extend.sh <contract-id> onpar-admin 30   # optional: pay rent for 30 more days
scripts/bindings.sh                              # regenerate the app's typed client after changing the contract
```

Put the new contract ID in `app/src/config/testnet.json`, or set `VITE_ONPAR_CONTRACT` in
`app/.env.local`. Every address the app and the deploy script use lives in that one file. The
mainnet addresses for the read-only check are in [`app/src/config/mainnet.ts`](app/src/config/mainnet.ts).

## Layout

| | |
| --- | --- |
| `contracts/onpar/src/lib.rs` | entry points: invoices, quote, pay, admin |
| `contracts/onpar/src/guard.rs` | fair price and deviation, overflow-checked |
| `contracts/onpar/src/venue.rs` | Soroswap and Aquarius adapters |
| `contracts/onpar/src/storage.rs`, `events.rs` | records and their rent, events for payments and every config change |
| `contracts/onpar/src/test.rs` | tests with a mock oracle, router and pool |
| `app/src/config/` | `testnet.json` (single source), `mainnet.ts` |
| `app/src/contract/` | generated client (`scripts/bindings.sh`) |
| `app/src/lib/`, `app/src/hooks/` | quotes, payments, guard maths, wallet, live route checks |
| `app/src/pages/` | payment links, checkout and receipt |
| `app/src/landing/` | the landing page, with the live mainnet route check |
| `scripts/` | deploy, extend rent, regenerate bindings |

## Licence

MIT. See [LICENSE](LICENSE).

---

<p align="center">
  <sub>Built for Stellar Hacks: Full Orbit with Soroban, Reflector, Soroswap, Aquarius and Stellar Wallets Kit.</sub><br/>
  <sub><b>Pay on par.</b></sub>
</p>
