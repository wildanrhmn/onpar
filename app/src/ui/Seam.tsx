import c from "./card.module.css";

/** The arrow between the two legs of a swap card. */
export function Seam() {
  return (
    <span className={c.seam} aria-hidden="true">
      <svg viewBox="0 0 24 24" width="18" height="18">
        <path d="M12 5v14M6 13l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
