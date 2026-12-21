import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Fluid } from "./components/Fluid";
import { Checkout } from "./pages/Checkout";
import { Merchant } from "./pages/Merchant";

export default function App() {
  return (
    <BrowserRouter>
      <Fluid />
      <Routes>
        <Route path="/pay/:id" element={<Checkout />} />
        <Route path="/links" element={<Merchant />} />
        <Route path="*" element={<Navigate to="/links" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
