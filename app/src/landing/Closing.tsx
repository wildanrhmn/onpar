import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { gsap, reduceMotion } from "../effects/motion";
import { TokenIcon } from "../ui/TokenChip";
import { Wordmark } from "../ui/Wordmark";
import p from "./panel.module.css";
import s from "./Closing.module.css";

const CURRENCIES = ["USDC", "EURC"] as const;

// "1000.5" shows as "1,000.5"; what's kept is the plain number.
const grouped = (v: string) => {
  const [whole, frac] = v.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac !== undefined ? `.${frac}` : "");
};

const FOOTER = [
  {
    title: "Onpar",
    links: [
      { label: "How it works", href: "#how" },
      { label: "Merchants", href: "#merchants" },
      { label: "Developers", href: "#developers" },
      { label: "Honest answers", href: "#answers" },
    ],
  },
  { title: "App", links: [{ label: "Payment links", to: "/links" }] },
  {
    title: "Built on",
    links: [
      { label: "Stellar", ext: "https://stellar.org" },
      { label: "Reflector", ext: "https://reflector.network" },
      { label: "Soroswap", ext: "https://soroswap.finance" },
      { label: "Aquarius", ext: "https://aqua.network" },
    ],
  },
];

/** The last word: start a payment link from here, then the footer. */
export function Closing() {
  const root = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const [amount, setAmount] = useState("1000");
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("USDC");
  const valid = /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0;

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-rise]", {
        y: 28,
        opacity: 0,
        duration: 0.9,
        stagger: 0.08,
        ease: "expo.out",
        scrollTrigger: { trigger: el, start: "top 80%", once: true },
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <footer ref={root} className={`${p.panel} ${s.panel}`}>
      <div className={p.inner}>
        <form
          className={s.cta}
          data-rise
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) navigate(`/links?amount=${amount}&token=${currency}`);
          }}
        >
          <h2 className={p.h2}>
            Name the amount. <span className={p.dim}>Onpar checks the rest.</span>
          </h2>
          <div className={s.row}>
            <label className={s.field}>
              <span className={s.sr}>Amount</span>
              <input
                inputMode="decimal"
                autoComplete="off"
                maxLength={15}
                value={grouped(amount)}
                placeholder="0"
                onChange={(e) => setAmount(e.target.value.replace(/,/g, "").replace(/[^\d.]/g, ""))}
              />
            </label>
            <div className={s.currencies} role="radiogroup" aria-label="Currency">
              {CURRENCIES.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={currency === c} onClick={() => setCurrency(c)}>
                  <TokenIcon symbol={c} size={20} />
                  {c}
                </button>
              ))}
            </div>
            <button type="submit" className={s.go} disabled={!valid}>
              Create payment link
            </button>
          </div>
          <p className={s.note}>No account to open. Onpar takes no cut.</p>
        </form>

        <div className={s.foot} data-rise>
          <div className={s.brand}>
            <Wordmark />
            <p>Fair-rate payments on Stellar.</p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title} className={s.col}>
              <h3>{col.title}</h3>
              {col.links.map((l) =>
                "to" in l && l.to ? (
                  <Link key={l.label} to={l.to}>
                    {l.label}
                  </Link>
                ) : "ext" in l && l.ext ? (
                  <a key={l.label} href={l.ext} target="_blank" rel="noreferrer">
                    {l.label} <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <a key={l.label} href={"href" in l ? l.href : undefined}>
                    {l.label}
                  </a>
                ),
              )}
            </nav>
          ))}
        </div>

        <div className={s.base}>
          <span>© 2026 Onpar</span>
          <span>Market prices from Reflector. Quotes from Soroswap and Aquarius.</span>
        </div>
      </div>
    </footer>
  );
}
