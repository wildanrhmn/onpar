import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { gsap, reduceMotion, SplitText } from "../effects/motion";
import { goTo } from "../effects/smooth";
import { groupDigits } from "../lib/format";
import { TokenIcon } from "../ui/TokenChip";
import { Tile } from "./Tile";
import s from "./Closing.module.css";

const CURRENCIES = ["USDC", "EURC"] as const;

const FOOTER = [
  {
    title: "Onpar",
    links: [
      { label: "How it works", id: "how" },
      { label: "Live routes", id: "routes" },
      { label: "Rules", id: "rules" },
      { label: "FAQ", id: "faq" },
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

/** Start a payment link from here, then the name, large, and the footer. */
export function Closing() {
  const root = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const [amount, setAmount] = useState("1000");
  const [currency, setCurrency] = useState<(typeof CURRENCIES)[number]>("USDC");
  const valid = /^\d+(\.\d+)?$/.test(amount) && Number(amount) > 0;

  // The name fills the footer's width exactly, whatever the screen and once the font has loaded.
  useLayoutEffect(() => {
    const name = root.current?.querySelector<HTMLElement>("[data-name]");
    if (!name) return;
    const fit = () => {
      name.style.fontSize = "100px";
      name.style.fontSize = `${(name.parentElement!.clientWidth / name.scrollWidth) * 100}px`;
    };
    fit();
    document.fonts.ready.then(fit, () => {});
    const ro = new ResizeObserver(fit);
    ro.observe(name.parentElement!);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-form] > *", { y: 50, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 80%", once: true } });
      const split = SplitText.create("[data-word]", { type: "chars", mask: "chars" });
      const trigger = { trigger: "[data-name]", start: "top 92%", once: true };
      gsap.from(split.chars, { yPercent: 110, duration: 1.2, stagger: 0.05, ease: "power4.out", scrollTrigger: trigger });
      gsap.from("[data-name] [data-tile]", { scale: 0, rotate: -90, duration: 1.4, ease: "elastic.out(1, 0.6)", delay: 0.2, scrollTrigger: trigger });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <footer ref={root} className={s.footer} data-closing>
      <form
        className={s.form}
        data-form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) navigate(`/links?amount=${amount}&token=${currency}`);
        }}
      >
        <h2 className={s.ask}>Start a payment link.</h2>
        <p className={s.hint}>Name the amount. Onpar checks every route when they pay.</p>
        <div className={s.row}>
          <label className={s.field}>
            <span className={s.sr}>Amount</span>
            <input
              inputMode="decimal"
              autoComplete="off"
              maxLength={15}
              value={groupDigits(amount)}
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
            Create link
          </button>
        </div>
      </form>

      <div className={s.nameBox}>
        <p className={s.name} data-name aria-hidden="true">
          <span data-word>On</span>
          <Tile className={s.tile} data-tile />
          <span data-word>par.</span>
        </p>
      </div>

      <div className={s.foot}>
        <p className={s.about}>Payment links in USDC, EURC or XLM, never priced over the market.</p>
        <div className={s.cols}>
        {FOOTER.map((col) => (
          <nav key={col.title} aria-label={col.title} className={s.col}>
            <h3>{col.title}</h3>
            {col.links.map((l) =>
              "to" in l ? (
                <Link key={l.label} to={l.to}>
                  {l.label}
                </Link>
              ) : "ext" in l ? (
                <a key={l.label} href={l.ext} target="_blank" rel="noreferrer">
                  {l.label} <span aria-hidden="true">↗</span>
                </a>
              ) : (
                <a key={l.label} href={`#${l.id}`} onClick={goTo(l.id)}>
                  {l.label}
                </a>
              ),
            )}
          </nav>
        ))}
        </div>
      </div>

      <div className={s.base}>
        <span>© 2026 Onpar</span>
        <span>Market prices from Reflector. Quotes from Soroswap and Aquarius.</span>
      </div>
    </footer>
  );
}
