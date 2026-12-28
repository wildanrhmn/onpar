import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { goTo } from "../effects/smooth";
import { Wordmark } from "../ui/Wordmark";
import s from "./LandingNav.module.css";

const LINKS = [
  { id: "how", label: "How it works" },
  { id: "routes", label: "Live routes" },
  { id: "rules", label: "Rules" },
  { id: "faq", label: "FAQ" },
];

/** Logo and app link stay put; the section links step aside once the hero is gone. */
export function LandingNav() {
  const [past, setPast] = useState(false);

  useEffect(() => {
    const on = () => setPast(scrollY > innerHeight * 0.4);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, []);

  return (
    <header className={s.bar} data-past={past || undefined}>
      <a href="#top" className={s.logo} onClick={goTo("top")} aria-label="Onpar, back to top">
        <Wordmark />
      </a>
      <nav className={s.links} aria-label="Sections">
        {LINKS.map((l) => (
          <a key={l.id} href={`#${l.id}`} onClick={goTo(l.id)}>
            {l.label}
          </a>
        ))}
      </nav>
      <Link to="/links" className={s.app}>
        Open app
      </Link>
    </header>
  );
}
