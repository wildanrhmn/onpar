import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PillLink } from "../ui/Pill";
import { Wordmark } from "../ui/Wordmark";
import s from "./LandingNav.module.css";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#merchants", label: "Merchants" },
  { href: "#developers", label: "Developers" },
];

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false);
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const on = () => setScrolled(scrollY > 8);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);

  // One soft pill slides under whichever link the pointer is on.
  const point = (el: HTMLElement | null) => {
    const m = marker.current;
    if (!m) return;
    if (!el) {
      m.style.opacity = "0";
      return;
    }
    m.style.opacity = "1";
    m.style.width = `${el.offsetWidth}px`;
    m.style.transform = `translateX(${el.offsetLeft}px)`;
  };

  return (
    <header className={s.nav} data-scrolled={scrolled || undefined}>
      <Link to="/" className={s.brand} aria-label="Onpar home">
        <Wordmark />
      </Link>
      <nav className={s.links} aria-label="Sections" onPointerLeave={() => point(null)}>
        <span ref={marker} className={s.marker} aria-hidden="true" />
        {LINKS.map((l) => (
          <a key={l.href} href={l.href} onPointerEnter={(e) => point(e.currentTarget)} onFocus={(e) => point(e.currentTarget)} onBlur={() => point(null)}>
            {l.label}
          </a>
        ))}
      </nav>
      <PillLink to="/links" className={s.cta}>
        Open app
      </PillLink>
    </header>
  );
}
