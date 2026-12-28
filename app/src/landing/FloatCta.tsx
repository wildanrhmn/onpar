import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Coins } from "./Coins";
import s from "./FloatCta.module.css";

/** One way in that follows the page between the hero and the footer, which both have their own. */
export function FloatCta() {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const footer = document.querySelector("[data-closing]");
    let footerIn = false;
    const update = () => setShown(scrollY > innerHeight * 0.7 && !footerIn);
    const io = new IntersectionObserver(([e]) => {
      footerIn = e.isIntersecting;
      update();
    });
    if (footer) io.observe(footer);
    update();
    addEventListener("scroll", update, { passive: true });
    return () => {
      io.disconnect();
      removeEventListener("scroll", update);
    };
  }, []);

  return (
    <Link to="/links" className={s.cta} data-shown={shown || undefined} aria-hidden={!shown} tabIndex={shown ? 0 : -1}>
      <Coins size={26} />
      <span className={s.label}>Create a payment link</span>
    </Link>
  );
}
