import type { ReactNode } from "react";
import f from "../ui/frame.module.css";

type Props = {
  id?: string;
  kicker: string;
  /** "quiet" greys the dot, for anything that isn't live. */
  tone?: "live" | "quiet";
  title: string;
  dim: string;
  lead?: ReactNode;
};

/** A page's label, its two-tone headline, and one line beside it. */
export function PageHead({ id, kicker, tone = "live", title, dim, lead }: Props) {
  return (
    <>
      <p className={f.eyebrow} data-tone={tone} data-eyebrow>
        <i aria-hidden="true" />
        {kicker}
      </p>
      <header className={f.head}>
        <h1 id={id} className={f.title}>
          <span data-line>{title}</span> <span data-line className={f.dim}>{dim}</span>
        </h1>
        {lead && (
          <p className={f.lead} data-rise>
            {lead}
          </p>
        )}
      </header>
    </>
  );
}
