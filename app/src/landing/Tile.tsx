/** The mark on its dark tile, as set into the headline. */
export function Tile({ className, ...rest }: { className?: string } & Record<`data-${string}`, boolean>) {
  return (
    <span className={className} aria-hidden="true" {...rest}>
      <svg viewBox="0 0 32 32" width="100%" height="100%">
        <rect width="32" height="32" rx="7.5" fill="var(--deep)" />
        <circle cx="16" cy="16" r="10" fill="var(--lime)" />
        <rect x="10.5" y="12.2" width="11" height="2.6" rx="1.3" fill="var(--deep)" />
        <rect x="10.5" y="17.2" width="11" height="2.6" rx="1.3" fill="var(--deep)" />
      </svg>
    </span>
  );
}
