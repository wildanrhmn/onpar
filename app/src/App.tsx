import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Fluid } from "./components/Fluid";
import { Landing } from "./landing/Landing";
import { Checkout } from "./pages/Checkout";
import { Merchant } from "./pages/Merchant";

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
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route element={<AppShell />}>
          <Route path="/pay/:id" element={<Checkout />} />
          <Route path="/links" element={<Merchant />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
