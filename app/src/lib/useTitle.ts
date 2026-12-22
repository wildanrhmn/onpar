import { useEffect } from "react";

export const SITE_TITLE = "Onpar: fair-rate payments on Stellar";

/** Sets the tab title for a page; the landing page keeps the site title. */
export function useTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} · Onpar` : SITE_TITLE;
  }, [page]);
}
