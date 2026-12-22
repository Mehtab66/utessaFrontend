/** The small yellow crown on pages that need a paid plan. */
export default function PaidCrown({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="#F4B81B" role="img" aria-label="Paid plan">
      <path d="M3.2 8.1c0-.9 1-1.4 1.7-.8l3.3 2.6 2.9-4.9c.4-.7 1.4-.7 1.8 0l2.9 4.9 3.3-2.6c.7-.6 1.7-.1 1.7.8l-1.3 7.6c-.1.6-.6 1-1.2 1H5.7c-.6 0-1.1-.4-1.2-1z" />
      <rect x="4.7" y="18" width="14.6" height="2.2" rx="1.1" />
    </svg>
  )
}
