import { Component, type ReactNode } from "react";
import f from "../ui/frame.module.css";
import ui from "../ui/ui.module.css";
import { PageHead } from "./PageHead";

type State = { failed: boolean };

/** Last line of defence: a page that throws shows a way back instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    // Plain links, not the router's: whatever broke may be the router itself.
    return (
      <main className={f.inner}>
        <PageHead kicker="Something went wrong" tone="quiet" title="This page hit a problem." dim="Nothing was paid or changed." lead="Reload to try again. If it keeps happening, start again from the home page." />
        <div className={f.actions}>
          <a className={`${ui.pill} ${ui.primary}`} href={location.pathname}>
            Reload
          </a>
          <a className={`${ui.pill} ${ui.ghost}`} href="/">
            Go to the home page
          </a>
        </div>
      </main>
    );
  }
}
