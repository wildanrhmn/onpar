/** A coin marked "=": what you're paid equals what you asked. Same geometry as public/favicon.svg. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <circle cx="16" cy="16" r="13.5" fill="#0cc45c" stroke="currentColor" strokeWidth="2.4" />
      <rect x="9.5" y="11.6" width="13" height="3" rx="1.5" fill="currentColor" />
      <rect x="9.5" y="17.4" width="13" height="3" rx="1.5" fill="currentColor" />
    </svg>
  );
}
