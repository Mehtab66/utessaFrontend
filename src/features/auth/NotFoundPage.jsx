import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'

/** Shown for any address that is not a real page. */
export default function NotFoundPage() {
  const { isAuthenticated } = useAuth()
  const home = isAuthenticated ? '/app' : '/login'
  return (
    <div className="flex min-h-screen items-center justify-center bg-mist-25 px-6">
      <div className="max-w-md text-center">
        <p className="m-0 text-[13px] font-semibold uppercase tracking-wide text-mist-500">404</p>
        <h1 className="m-0 mt-2 text-[28px] font-semibold text-ink-950">Page not found</h1>
        <p className="m-0 mt-2 text-[14.5px] leading-relaxed text-mist-600">
          That address is not a page in Utessa. Check the link, or go back to {isAuthenticated ? 'Home' : 'Sign in'}.
        </p>
        <Link
          to={home}
          className="mt-6 inline-flex rounded-lg bg-brand-600 px-4 py-2 text-[13.5px] font-semibold text-white no-underline hover:bg-brand-700"
        >
          {isAuthenticated ? 'Back to Home' : 'Go to Sign in'}
        </Link>
      </div>
    </div>
  )
}
