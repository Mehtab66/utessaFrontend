import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from './AuthContext'
import { IDLE_MS, WARN_MS, idleFor, idleTooLong, markActive, rememberIdleSignOut } from './idle'
import { Button, Modal } from '../../features/crm/ui'

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']

/** Signs out after 30 minutes without activity, with a warning in the last minute. Any movement keeps the session. */
export default function IdleSignOut() {
  const { isAuthenticated, logout } = useAuth()
  const [left, setLeft] = useState(null)
  const leaving = useRef(false)

  const signOut = useCallback(async () => {
    if (leaving.current) return
    leaving.current = true
    rememberIdleSignOut()
    await logout()
    setLeft(null)
    leaving.current = false
  }, [logout])

  useEffect(() => {
    if (!isAuthenticated) return undefined
    if (!idleTooLong()) markActive()
    let marked = Date.now()
    const check = () => {
      const rest = IDLE_MS - idleFor()
      if (rest <= 0) signOut()
      else setLeft(rest <= WARN_MS ? Math.ceil(rest / 1000) : null)
    }
    const used = () => {
      // A computer that just woke up: the time is already over, moving the mouse must not bring the session back
      if (idleTooLong()) { signOut(); return }
      const now = Date.now()
      if (now - marked < 5000) return
      marked = now
      markActive()
      setLeft(null)
    }
    EVENTS.forEach((e) => window.addEventListener(e, used, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 1000)
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, used))
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [isAuthenticated, signOut])

  const stay = useCallback(() => { markActive(); setLeft(null) }, [])
  return (
    <Modal
      open={isAuthenticated && left !== null}
      size="sm"
      title="Are you still there?"
      onClose={stay}
      footer={<Button onClick={stay}>Stay signed in</Button>}
    >
      <p className="m-0 text-[14px] text-navy">There was no activity for a while. To protect patient information, you will be signed out in {left} {left === 1 ? 'second' : 'seconds'}.</p>
    </Modal>
  )
}
