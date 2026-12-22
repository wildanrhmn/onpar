import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Fluid } from "./components/Fluid";
import { Landing } from "./landing/Landing";
import { Checkout } from "./pages/checkout/Checkout";
import { Merchant } from "./pages/Merchant";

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
