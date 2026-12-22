import "./tokens.css";
import { Answers } from "./Answers";
import { Closing } from "./Closing";
import { Developers } from "./Developers";
import { Facts } from "./Facts";
import { Hero } from "./Hero";
import { HiddenCost } from "./HiddenCost";
import { HowItWorks } from "./HowItWorks";
import { useTitle } from "../hooks/useTitle";
import { LandingNav } from "./LandingNav";
import { Merchants } from "./Merchants";

export function Landing() {
  useTitle();
  return (
    <div data-surface="landing">
      <LandingNav />
      <main>
        <Hero />
        <Facts />
        <HiddenCost />
        <HowItWorks />
        <Merchants />
        <Developers />
        <Answers />
      </main>
      <Closing />
    </div>
  );
}
