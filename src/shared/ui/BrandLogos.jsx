/**
 * Logos of the services people connect (Google, Microsoft, Zoom), in their own colours.
 * Used only on connect buttons and connected-account rows, as each brand's guidelines allow.
 */

export function GoogleLogo({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export function MicrosoftLogo({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="0" y="0" width="10" height="10" fill="#F25022" />
      <rect x="11" y="0" width="10" height="10" fill="#7FBA00" />
      <rect x="0" y="11" width="10" height="10" fill="#00A4EF" />
      <rect x="11" y="11" width="10" height="10" fill="#FFB900" />
    </svg>
  )
}

export function ZoomLogo({ size = 18, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="#0B5CFF" />
      <rect x="9" y="16" width="21" height="16" rx="4" fill="#fff" />
      <path fill="#fff" d="M32 21.6l6.1-4.3c.8-.6 1.9 0 1.9 1v11.4c0 1-1.1 1.6-1.9 1l-6.1-4.3z" />
    </svg>
  )
}

/** Logo for a provider code (GOOGLE, MICROSOFT, ZOOM). */
export function ProviderLogo({ provider, size = 18, className = '' }) {
  if (provider === 'MICROSOFT') return <MicrosoftLogo size={size} className={className} />
  if (provider === 'ZOOM') return <ZoomLogo size={size} className={className} />
  return <GoogleLogo size={size} className={className} />
}
