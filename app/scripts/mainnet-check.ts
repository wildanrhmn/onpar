// Read-only: prices real mainnet routes the way Onpar's contract would, and says which it
// would refuse. Nothing is signed or sent. Run with `npm run check:mainnet [amounts...]`.
import { MAINNET, type MainnetSymbol } from "../src/config/mainnet.ts";
import { MAX_DEVIATION_BPS, MAX_PRICE_AGE, checkRoutes, marketServer, usdPrice } from "../src/lib/market.ts";

const server = marketServer(process.env.MAINNET_RPC_URL);
const fmt = (units: bigint) => (Number(units) / 1e7).toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

async function main() {
  const amounts = process.argv.slice(2).map(Number).filter((n) => n > 0);
  const sizes = amounts.length ? amounts : [10, 100, 1000];
  const now = Math.floor(Date.now() / 1000);
  const symbols = Object.keys(MAINNET.tokens) as MainnetSymbol[];

  console.log(`Onpar guard on Stellar mainnet, ${new Date().toISOString()}`);
  console.log(`Refuses any route more than ${Number(MAX_DEVIATION_BPS) / 100}% above the oracle price, or priced from data older than ${MAX_PRICE_AGE / 60} min.\n`);

  for (const s of symbols) {
    const p = await usdPrice(server, s);
    const age = now - p.timestamp;
    console.log(`  ${s.padEnd(5)} $${(Number(p.price) / 1e14).toFixed(6)}  (${age}s old${age > MAX_PRICE_AGE ? ", STALE" : ""})`);
  }

  let fair = 0, refused = 0, unavailable = 0;
  for (const out of ["USDC", "EURC"] as const) {
    for (const size of sizes) {
      const amountOut = BigInt(Math.round(size * 1e7));
      for (const inSym of symbols.filter((s) => s !== out)) {
        console.log(`\nInvoice ${size} ${out}, paid with ${inSym}`);
        const check = await checkRoutes(server, out, inSym, amountOut, now);
        for (const r of check.routes) {
          const name = `  ${r.label.padEnd(27)}`;
          const q = r.quote;
          if (!q) {
            unavailable++;
            console.log(`${name}no liquidity for this size`);
            continue;
          }
          if (q.within_guard) fair++; else refused++;
          const pct = `${q.deviation_bps >= 0n ? "+" : ""}${(Number(q.deviation_bps) / 100).toFixed(2)}%`;
          console.log(`${name}${fmt(q.amount_in).padStart(14)} ${inSym.padEnd(4)} vs fair ${fmt(check.fair).padStart(14)}  ${pct.padStart(8)}  ${q.within_guard ? "fair" : "REFUSED"}`);
        }
      }
    }
  }
  console.log(`\n${fair} fair, ${refused} refused, ${unavailable} without liquidity.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
