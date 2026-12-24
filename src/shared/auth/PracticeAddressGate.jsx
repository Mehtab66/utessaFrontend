import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from './AuthContext'
import { isPracticeEntry, rightAddress } from './practiceAddress'

/** Moves to the signed-in practice's own web address. Shows no page while moving, so nothing flashes on the wrong address. */
export default function PracticeAddressGate({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  const target = loading ? null : rightAddress(user, location)
  useEffect(() => {
    if (target) window.location.replace(target)
  }, [target])
  return target || (loading && isPracticeEntry(location.pathname)) ? null : children
}
