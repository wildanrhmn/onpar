import "@fontsource-variable/onest";
import { useTitle } from "../hooks/useTitle";
import { useSmoothScroll } from "../effects/smooth";
import { AppScreens } from "./AppScreens";
import { Closing } from "./Closing";
import { Faq } from "./Faq";
import { FloatCta } from "./FloatCta";
import { Hero } from "./Hero";
import { LandingNav } from "./LandingNav";
import { RouteWheel } from "./RouteWheel";
import { Rules } from "./Rules";
import { Stack } from "./Stack";
import { Statement } from "./Statement";
import { Trust } from "./Trust";
import s from "./Landing.module.css";

export function Landing() {
  useTitle();
  useSmoothScroll();
  return (
    <div className={s.page}>
      <LandingNav />
      <main>
        <Hero />
        <AppScreens />
        <RouteWheel />
        <Statement />
        <Stack />
        <Trust />
        <Rules />
        <Faq />
      </main>
      <Closing />
      <FloatCta />
    </div>
  );
}
