import { useLayoutEffect } from "react";
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Fluid } from "./components/Fluid";
import { Landing } from "./landing/Landing";
import { Checkout } from "./pages/checkout/Checkout";
import { Merchant } from "./pages/Merchant";

/** A new page starts at its top; only in-page anchors keep their own scroll. */
function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

/** The app pages share the fluid background; the landing page has its own look. */
function AppShell() {
  return (
    <>
      <Fluid />
      <Outlet />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route element={<AppShell />}>
            <Route path="/pay/:id" element={<Checkout />} />
            <Route path="/links" element={<Merchant />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
