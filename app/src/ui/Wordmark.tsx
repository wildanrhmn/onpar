import s from "./ui.module.css";

/** Two currencies meeting in one: the mark, then the name. */
export function Wordmark() {
  return (
    <span className={s.wordmark}>
      <svg viewBox="0 0 32 24" width="32" height="24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
        <circle cx="20" cy="12" r="10" fill="var(--mint)" fillOpacity="0.9" />
        <path d="M20 2a10 10 0 0 1 0 20" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      Tender
    </span>
  );
}
