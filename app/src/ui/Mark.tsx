/** Two currencies of equal value, level on one line. Same geometry as public/favicon.svg. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      <circle cx="8.5" cy="13" r="5.2" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <circle cx="23.5" cy="13" r="6.5" fill="#0b7a55" />
      <path d="M2 26.5h28" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
