export function ReindeerMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M26 26c-2-6-6-9-11-9" />
      <path d="M22 18c-1-5-3-8-6-10" />
      <path d="M38 26c2-6 6-9 11-9" />
      <path d="M42 18c1-5 3-8 6-10" />
      <path d="M22 33c0-6 4.5-10 10-10s10 4 10 10v5c0 8-4.5 13-10 13s-10-5-10-13Z" />
      <circle cx="28" cy="35" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="36" cy="35" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="32" cy="46" r="3.2" fill="currentColor" stroke="none" />
    </svg>
  )
}
