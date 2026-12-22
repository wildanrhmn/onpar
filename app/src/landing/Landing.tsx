import "./tokens.css";
import { Facts } from "./Facts";
import { Hero } from "./Hero";
import { HiddenCost } from "./HiddenCost";
import { useTitle } from "../hooks/useTitle";
import { LandingNav } from "./LandingNav";

export function Landing() {
  useTitle();
  return (
    <div data-surface="landing">
      <LandingNav />
      <main>
        <Hero />
        <Facts />
        <HiddenCost />
      </main>
    </div>
  );
}
