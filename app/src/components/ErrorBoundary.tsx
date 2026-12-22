import { Component, type ReactNode } from "react";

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
    return (
      <main style={{ maxWidth: 520, margin: "20vh auto", padding: "0 24px", fontFamily: "system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 28, letterSpacing: "-0.02em" }}>This page hit a problem.</h1>
        <p style={{ color: "#555", lineHeight: 1.5 }}>Nothing was paid or changed. Reload to try again.</p>
        <p>
          <a href={location.pathname}>Reload</a> · <a href="/">Go to the home page</a>
        </p>
      </main>
    );
  }
}
