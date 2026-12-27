import { useCallback, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { isModulePaused } from '../shared/security/roles'
import { accessCard } from './welcome/accessCard'
import { logoOpens } from './welcome/logoOpens'

/*
 * The full-screen animation right after sign-up ("signup": the access card) and when the practice
 * adds a module later ("add": the logo opens). Both end on the real page (`page`), which they move
 * or uncover while playing and leave untouched afterwards. People who turned motion off in their
 * device get a still picture for a few seconds instead.
 */
const STILL_MS = 3500
const FADE_MS = 250
const PAGE_STYLES = ['transformOrigin', 'position', 'zIndex']

export default function WelcomeAnimation({ mode = 'signup', modules = [], practice, person, page, onDone }) {
  const rootRef = useRef(null)
  const sceneRef = useRef(null)
  const skipRef = useRef(null)
  const stopRef = useRef(null)
  const doneRef = useRef(onDone)
  useLayoutEffect(() => { doneRef.current = onDone })
  const key = modules.filter((id) => !isModulePaused(id)).join(',')

  useLayoutEffect(() => {
    const root = rootRef.current, host = sceneRef.current
    const ids = key ? key.split(',') : []
    if (!page) return undefined // the page element is handed over right after the first render
    if (!root || !host || (mode === 'add' && !ids.length)) { doneRef.current?.(); return undefined }

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const before = PAGE_STYLES.map((name) => page.style[name])
    let scene = null, run = 0, ended = false
    const timers = new Set()
    const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }

    const restore = () => PAGE_STYLES.forEach((name, i) => { page.style[name] = before[i] })
    function clear() {
      run += 1
      timers.forEach(clearTimeout)
      timers.clear()
      scene?.animations.forEach((a) => a.cancel())
      scene = null
      restore()
    }
    function finish(fade) {
      if (ended) return
      ended = true
      page.removeAttribute('inert')
      if (!fade || !scene) { clear(); doneRef.current?.(); return }
      // Hold the picture where it is and fade it out over the page, which is back in its place.
      run += 1
      scene.animations.forEach((a) => (a.effect.target === page ? a.cancel() : a.pause()))
      restore()
      root.classList.add('is-hiding')
      later(() => { clear(); doneRef.current?.() }, FADE_MS)
    }

    function start(from = 0) {
      clear()
      const me = run
      host.replaceChildren()
      root.classList.add('is-waiting')
      const draw = mode === 'add' ? logoOpens : accessCard
      try {
        scene = draw({ root: host, page, width: root.clientWidth, height: root.clientHeight, practice: practice || 'Your practice', person: person || '', modules: ids })
      } catch (err) {
        // The animation is a nicety: never keep anyone away from their dashboard because of it.
        console.error('Welcome animation could not start', err)
        finish(false)
        return
      }
      const { animations, images, duration, still, caption } = scene
      const ready = Promise.all(images.map((i) => i.decode().catch(() => {})))
      Promise.race([ready, new Promise((r) => { setTimeout(r, 1500) })]).then(() => {
        if (me !== run || ended) return
        root.classList.remove('is-waiting')
        const at = reduced ? still : Math.min(from, duration - 1)
        animations.forEach((a) => { a.currentTime = at })
        if (reduced && caption) caption[0].currentTime = caption[1]
        if (reduced) { later(() => finish(true), STILL_MS); return }
        animations.forEach((a) => a.play())
        animations[0].finished.then(() => me === run && finish(false)).catch(() => {})
        later(() => finish(false), duration - at + 3000)
      })
    }

    // Turning a phone or resizing the window redraws the scene and carries on from the same moment.
    let size = `${root.clientWidth}x${root.clientHeight}`, resizing
    const onResize = () => {
      clearTimeout(resizing)
      resizing = setTimeout(() => {
        const next = `${root.clientWidth}x${root.clientHeight}`
        if (ended || next === size) return
        size = next
        start(Number(scene?.animations[0]?.currentTime) || 0)
      }, 120)
    }
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); finish(true) } }

    root.classList.remove('is-hiding')
    page.setAttribute('inert', '')
    stopRef.current = () => finish(true)
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKey, true)
    start()
    skipRef.current?.focus({ preventScroll: true })
    return () => {
      ended = true
      clearTimeout(resizing)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKey, true)
      clear()
      page.removeAttribute('inert')
    }
    // Names are fixed for the few seconds this plays; a profile refresh must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, key, page])

  const skip = useCallback(() => stopRef.current?.(), [])

  return createPortal(
    <div ref={rootRef} className="welcome-anim is-waiting" role="dialog" aria-modal="true" aria-label={mode === 'add' ? 'Opening your new module' : 'Opening your practice'}>
      <div ref={sceneRef} className="wa-scene" aria-hidden="true" />
      <button ref={skipRef} type="button" className="wa-skip" onClick={skip}>Skip</button>
    </div>,
    document.body,
  )
}
