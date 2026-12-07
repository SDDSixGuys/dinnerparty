/** The plate mark (public/icon.svg), drawn in the current theme's colours. */
export default function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <circle cx="32" cy="32" r="17" fill="currentColor" />
      <circle cx="32" cy="32" r="11.5" fill="var(--c-bg)" opacity="0.25" />
      <circle cx="32" cy="32" r="5" fill="var(--c-accent)" />
      <g fill="currentColor">
        <rect x="9.6" y="26" width="2" height="24" />
        <rect x="7.6" y="22" width="6" height="5" rx="1" />
        <rect x="7.6" y="14" width="1.2" height="9" />
        <rect x="10" y="14" width="1.2" height="9" />
        <rect x="12.4" y="14" width="1.2" height="9" />
        <rect x="52.4" y="32" width="2" height="18" />
        <path d="M52.4 17a1.9 1.9 0 0 1 3.8 0V33h-3.8z" />
      </g>
    </svg>
  );
}
