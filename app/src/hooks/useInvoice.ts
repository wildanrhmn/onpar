import { useCallback, useEffect, useState } from "react";
import { friendly } from "../lib/messages";
import { getInvoice, getPayment, type Invoice, type Payment } from "../lib/onpar";

export type LoadedInvoice =
  | { state: "loading" }
  | { state: "missing"; message: string }
  | { state: "ready"; invoice: Invoice; payment?: Payment; checkedAt: number };

async function fetchInvoice(id: bigint): Promise<LoadedInvoice> {
  const invoice = await getInvoice(id);
  const payment = invoice.status.tag === "Paid" ? await getPayment(id) : undefined;
  return { state: "ready", invoice, payment, checkedAt: Math.floor(Date.now() / 1000) };
}

const NOT_A_LINK = "This link doesn't point to an invoice. Check it with whoever sent it.";

/** Invoice `id` and, once paid, its payment record. `null` means the link had no valid id. */
export function useInvoice(id: bigint | null) {
  const [loaded, setLoaded] = useState<LoadedInvoice>(id === null ? { state: "missing", message: NOT_A_LINK } : { state: "loading" });

  useEffect(() => {
    if (id === null) return;
    let live = true;
    fetchInvoice(id).then(
      (r) => live && setLoaded(r),
      (e) => live && setLoaded({ state: "missing", message: friendly(e) }),
    );
    return () => {
      live = false;
    };
  }, [id]);

  const reload = useCallback(async () => {
    if (id !== null) setLoaded(await fetchInvoice(id));
  }, [id]);

  return { loaded, reload };
}
