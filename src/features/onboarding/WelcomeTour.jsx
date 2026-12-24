import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import UiIcon from '../../shared/ui/Icon'
import { api } from '../../shared/api/client'
import { Button, ConfirmModal } from '../crm/ui'
import { TOUR_MODULE_INFO, TOUR_ORDER, TOUR_PAGES } from './tourPages'
import TourArt, { artFor } from './TourArt'
import { castFor } from './TourCharacters'

/*
 * Guided tour — a small card on the right side of the screen that walks through each module
 * page by page: it opens the page, highlights it in the module sidebar and says what it is for.
 *   scope "full":   after signup (and "Take the tour"): every module the practice uses, in order.
 *   scope "module": the first time someone opens a module: just that module's pages.
 * "Skip <module>" jumps to the next module; "Skip all" ends the tour after a confirmation.
 * Tours seen are saved on the server (user_tours_seen): "welcome" plus one id per module.
 */

/** Marks tours as seen on the server; resolves to every tour this person has seen. */
export function saveToursSeen(ids) {
  return api('/api/v1/onboarding/tours', { method: 'POST', body: { tours: ids } })
}

/* Before the server kept this, tours seen were stored in the browser. Hand those over once. */
const LEGACY_KEY = (userId) => `utessa.tour.${userId || 'me'}`
export function takeLegacyToursSeen(userId) {
  try {
    const raw = localStorage.getItem(LEGACY_KEY(userId))
    if (!raw) return []
    localStorage.removeItem(LEGACY_KEY(userId))
    return Object.keys(JSON.parse(raw) || {})
  } catch { return [] }
}

function buildSteps(modules, pages) {
  const mods = TOUR_ORDER.filter((id) => modules.includes(id) && pages[id]?.length)
  const steps = [{ kind: 'intro', mods }]
  mods.forEach((mod) => {
    pages[mod].forEach((item, i) => steps.push({ kind: 'page', mod, item, index: i, count: pages[mod].length }))
  })
  steps.push({ kind: 'done', mods })
  return steps
}

function listNames(ids) {
  const names = ids.map((id) => TOUR_MODULE_INFO[id].name)
  return names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}

/*
 * Spotlights drawn as rings on top of the page (not classes on the page's own elements, which a
 * re-render would wipe). Each tick looks the element up again, so they follow re-renders,
 * scrolling and the page loading its data.
 *   nav:    the page's link in the module sidebar
 *   action: the page's main action (its first primary button, like "New lead")
 */
function findNav(to) {
  return to ? document.querySelector(`[data-tour-nav] a[href="${to}"]`) : null
}
function findAction() {
  return [...document.querySelectorAll('main button, main a')].find((b) =>
    /\bbg-brand-600\b/.test(b.className) && !b.disabled && b.offsetParent && !b.closest('.tour-card'))
}
const sameRect = (a, b) => a && b && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height
function useSpotlights(to) {
  const [spots, setSpots] = useState({ nav: null, action: null, label: '' })
  useEffect(() => {
    setSpots({ nav: null, action: null, label: '' })
    if (!to) return undefined
    let scrolledNav = false
    const rectOf = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return r.width ? { top: r.top, left: r.left, width: r.width, height: r.height } : null
    }
    const tick = () => {
      const navEl = findNav(to)
      if (navEl && !scrolledNav) { navEl.scrollIntoView({ block: 'nearest' }); scrolledNav = true }
      const actionEl = findAction()
      const nav = rectOf(navEl)
      const action = rectOf(actionEl)
      const label = actionEl ? actionEl.textContent.trim().slice(0, 32) : ''
      setSpots((prev) => (sameRect(prev.nav, nav) && sameRect(prev.action, action) && prev.label === label
        ? prev : { nav, action, label }))
    }
    const first = setTimeout(tick, 200)
    const timer = setInterval(tick, 250)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [to])
  return spots
}

const ART_HEIGHT = 196 // .ta-art height in index.css

function SpotRing({ rect, kind }) {
  if (!rect) return null
  const pad = kind === 'action' ? 4 : 2
  return (
    <div
      aria-hidden="true"
      className={`tour-ring tour-ring-${kind}`}
      style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
    />
  )
}

/* Where a tour was left, so closing the browser mid-tour resumes at the same step. */
const readProgress = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null } }
export function savedTourProgress(key) { return key ? readProgress(key) : null }

export default function WelcomeTour({ scope = 'full', modules = [], pages = {}, firstName = 'there', canInvite = false, progressKey, onModuleDone, onFinish, onNavigate }) {
  const steps = useMemo(() => buildSteps(modules, pages), [modules, pages])
  const sig = `${scope}:${modules.join(',')}`
  const [index, setIndex] = useState(() => {
    const saved = progressKey && readProgress(progressKey)
    return saved?.sig === sig ? Math.min(saved.index || 0, steps.length - 1) : 0
  })
  useEffect(() => {
    if (!progressKey) return
    try { localStorage.setItem(progressKey, JSON.stringify({ sig, scope, modules, index })) } catch { /* private mode */ }
  }, [progressKey, sig, scope, modules, index])
  const finish = (to) => {
    try { if (progressKey) localStorage.removeItem(progressKey) } catch { /* private mode */ }
    onFinish?.(to)
  }
  const [confirmSkip, setConfirmSkip] = useState(false)
  const location = useLocation()
  const step = steps[Math.min(index, steps.length - 1)]
  const info = step.mod ? TOUR_MODULE_INFO[step.mod] : null

  // Open the page this step is about
  const target = step.kind === 'page' ? step.item.to : null
  useEffect(() => {
    if (target && location.pathname !== target) onNavigate?.(target)
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps
  const spots = useSpotlights(target)
  const actionLabel = spots.label
  // Keep the card off the button it points at: on narrow screens, drop it below that button.
  const cardRef = useRef(null)
  const [cardTop, setCardTop] = useState(null)
  const [compact, setCompact] = useState(false) // small screens: hide the picture so the card fits
  useEffect(() => {
    const a = spots.action
    const card = cardRef.current
    if (!card) return
    // Natural height (the card may be capped to the window, so add up its parts at full size).
    const natural = [...card.children].reduce((n, el) => n + Math.max(el.offsetHeight, el.scrollHeight), 0)
    const full = natural + (compact ? ART_HEIGHT : 0)
    // In its usual bottom-right place the card has the window height minus its margins.
    const tooTall = full > window.innerHeight - 40
    if (!a) { setCardTop(null); setCompact(tooTall); return }
    const left = window.innerWidth - 20 - card.offsetWidth
    const overlaps = a.left + a.width > left && a.top + a.height > window.innerHeight - 20 - full
    const below = a.top + a.height + 14
    const room = window.innerHeight - 8
    if (!overlaps) { setCardTop(null); setCompact(tooTall) }
    else if (below + full < room) { setCardTop(below); setCompact(false) }
    else if (below + full - ART_HEIGHT < room) { setCardTop(below); setCompact(true) }
    else { setCardTop(null); setCompact(tooTall) }
  }, [spots.action, index]) // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback((to) => {
    // Leaving the last page of a module (forwards) marks that module as seen.
    const cur = steps[index]
    if (cur.kind === 'page' && to > index && steps[to]?.mod !== cur.mod) onModuleDone?.(cur.mod)
    setIndex(Math.max(0, Math.min(steps.length - 1, to)))
  }, [index, steps, onModuleDone])

  // Finishing the tour takes the person to the home screen; closing it early leaves them on the page they see.
  const next = () => (step.kind === 'done' ? finish('/app') : goTo(index + 1))
  const back = () => goTo(index - 1)
  const skipModule = () => {
    const after = steps.findIndex((s, i) => i > index && s.mod !== step.mod)
    onModuleDone?.(step.mod)
    setIndex(after === -1 ? steps.length - 1 : after)
  }

  useEffect(() => {
    const onKey = (e) => {
      if (confirmSkip || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return
      if (e.key === 'Escape') setConfirmSkip(true)
      else if (e.key === 'ArrowRight') nextRef.current()
      else if (e.key === 'ArrowLeft') backRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [confirmSkip])
  // Arrow keys move through the tour (refs keep the listener current without re-binding).
  const nextRef = useRef(next)
  const backRef = useRef(back)
  nextRef.current = next
  backRef.current = () => { if (step.kind === 'page') back() }

  const mods = steps[0].mods
  const nextMod = step.kind === 'page' ? steps.find((s, i) => i > index && s.mod !== step.mod)?.mod : null
  const lastOfModule = step.kind === 'page' && step.index === step.count - 1

  let kicker; let title; let text; let points
  if (step.kind === 'intro') {
    kicker = scope === 'full' ? 'Your workspace is ready' : 'Quick tour'
    title = scope === 'full' ? `Welcome to Utessa, ${firstName}` : `Welcome to ${listNames(mods)}`
    text = scope === 'full'
      ? `We’ll open each page of ${listNames(mods)} and show you what it’s for.`
      : `${TOUR_MODULE_INFO[mods[0]]?.intro || ''} We’ll walk you through each of its pages.`
    points = scope === 'full' && mods.length > 1 ? mods.map((m) => TOUR_MODULE_INFO[m].name) : null
  } else if (step.kind === 'page') {
    const content = TOUR_PAGES[step.item.id]
    kicker = null
    title = step.item.label
    text = content?.text || `This is ${step.item.label}. You can open it any time from the sidebar.`
    points = content?.points
  } else {
    kicker = 'All set'
    title = 'You’re ready to go'
    text = canInvite && scope === 'full'
      ? 'Utessa works best with your team. Invite them now, or start working on your own.'
      : 'You can replay this tour any time from your profile menu → Take the tour.'
  }

  const artKind = step.kind === 'page' ? artFor(step.item.id) : step.kind
  const cast = step.kind === 'page' ? castFor(step.item.id, step.mod)
    : scope === 'module' ? castFor(null, mods[0]) : ['frontdesk', 'doctor', 'manager']
  const overall = step.kind === 'page'
    ? (step.index + 1) / step.count
    : step.kind === 'done' ? 1 : 0.04

  return (
    <>
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        ref={cardRef}
        style={cardTop != null ? { top: cardTop, bottom: 'auto', maxHeight: `calc(100vh - ${cardTop}px - 8px)` } : undefined}
        className="tour-card fixed bottom-5 right-5 z-[45] flex max-h-[calc(100vh-40px)] w-[400px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[5px] border border-mist-200 bg-white shadow-[0_28px_56px_-18px_rgba(17,20,58,0.4)]"
      >
        {/* Small spaces: no picture and no empty dark strip, just the content with a light close button */}
        <div className="relative shrink-0">
          {!compact && <TourArt kind={artKind} color={info?.color || '#03767E'} mods={mods.map((m) => TOUR_MODULE_INFO[m])} cast={cast} stepKey={index} pageId={step.kind === 'page' ? step.item.id : null} />}
          {step.kind !== 'done' && (
            <button
              type="button"
              onClick={() => setConfirmSkip(true)}
              aria-label="Close tour"
              title="Close tour"
              className={`absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-[5px] transition-colors ${compact
                ? 'text-mist-500 hover:bg-mist-50 hover:text-ink-950'
                : 'bg-white/15 text-white backdrop-blur-sm hover:bg-white/25'}`}
            >
              <UiIcon name="x" className="h-4 w-4" />
            </button>
          )}
        </div>

        <div key={index} className={`tour-step min-h-0 overflow-y-auto px-6 pb-2 ${compact ? 'pr-14 pt-5' : 'pt-5'}`}>
          {kicker && (
            <p className="m-0 mb-1.5 flex items-center gap-2 text-[12px] font-semibold text-mist-600">
              {info && <span className="h-2 w-2 rounded-full" style={{ background: info.color }} />}
              {kicker}
            </p>
          )}
          <h2 id="tour-title" className="m-0 text-[20px] leading-tight text-ink-950">{title}</h2>
          <p className="m-0 mt-2 text-[14px] leading-relaxed text-mist-700">{text}</p>

          {points?.length > 0 && (
            <ul className="m-0 mt-3 grid list-none gap-1.5 p-0">
              {points.map((p) => (
                <li key={p} className="flex items-start gap-2 text-[13px] text-ink-900">
                  <UiIcon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
                  {p}
                </li>
              ))}
            </ul>
          )}

          {step.kind === 'page' && actionLabel && (
            <p className="m-0 mt-3 inline-flex items-center gap-2 rounded-[5px] border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[12.5px] text-brand-800">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" /></span>
              Try it: click <b className="font-semibold">{actionLabel}</b> on the page
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-end justify-between gap-4 px-6 pb-5 pt-4">
          <div className="min-w-0 flex-1">
            <div className="h-1.5 w-full max-w-[150px] overflow-hidden rounded-full bg-mist-100">
              <span className="block h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${overall * 100}%` }} />
            </div>
            {step.kind === 'page' && mods.length > 1 && (
              <button type="button" onClick={skipModule} className="mt-2 text-[12px] font-semibold text-mist-600 hover:text-ink-950">
                Skip {info.name}
              </button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {step.kind === 'page' && (
              <button type="button" onClick={back} className="px-2 text-[13.5px] font-semibold text-mist-600 hover:text-ink-950">Back</button>
            )}
            {step.kind === 'done' && canInvite && scope === 'full' && (
              <Button variant="secondary" size="lg" onClick={() => finish('/app/team')}>Invite team</Button>
            )}
            <Button size="lg" onClick={next} autoFocus>
              {step.kind === 'intro' ? 'Get started'
                : step.kind === 'done' ? 'Finish'
                  : lastOfModule && nextMod ? `Next: ${TOUR_MODULE_INFO[nextMod].name}`
                    : 'Next'}
            </Button>
          </div>
        </div>
      </div>

      <SpotRing rect={spots.nav} kind="nav" />
      <SpotRing rect={spots.action} kind="action" />

      <ConfirmModal
        open={confirmSkip}
        title="Close the tour?"
        message="You won’t see the rest of the tour. You can replay it any time from your profile menu → Take the tour."
        confirmLabel="Close tour"
        danger={false}
        onConfirm={() => { setConfirmSkip(false); finish() }}
        onClose={() => setConfirmSkip(false)}
      />
    </>
  )
}
