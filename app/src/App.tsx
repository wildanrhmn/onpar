import { useState } from "react";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { WalletPanel } from "./components/WalletPanel";
import { Merchant } from "./pages/Merchant";
import { Pay } from "./pages/Pay";
import type { Wallet } from "./lib/wallet";

export default function App() {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const bump = () => setRefreshKey((k) => k + 1);

  return (
    <BrowserRouter>
      <header>
        <h1><Link to="/">Tender</Link></h1>
        <p>Testnet</p>
      </header>
      <WalletPanel wallet={wallet} onWallet={setWallet} refreshKey={refreshKey} />
      <Routes>
        <Route path="/" element={<Merchant wallet={wallet} onChange={bump} />} />
        <Route path="/pay/:id" element={<Pay wallet={wallet} onChange={bump} />} />
      </Routes>
    </BrowserRouter>
  );
}
