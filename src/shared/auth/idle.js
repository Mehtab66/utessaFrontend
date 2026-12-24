/*
 * Sign-out after a time without mouse or keyboard, so patient information doesn't stay open on an empty desk.
 * All tabs share one "last active" time, so working in one tab keeps the others signed in.
 */
import { sharedStore, usesPracticeAddress } from './practiceAddress'

export const IDLE_MS = 30 * 60_000
export const WARN_MS = 60_000
export const IDLE_NOTICE = 'You were signed out because there was no activity for 30 minutes.'

const ACTIVE = 'utessa.lastActive'
const SIGNED_OUT = 'utessa.idleSignOut'
let here = 0

/** Milliseconds since anyone used Utessa in this browser; 0 when not known. */
export function idleFor() {
  let last = here
  try { last = Math.max(last, Number(usesPracticeAddress ? sharedStore.get(ACTIVE) : localStorage.getItem(ACTIVE)) || 0) } catch { /* private mode: this tab only */ }
  return last ? Date.now() - last : 0
}
export const idleTooLong = () => idleFor() >= IDLE_MS

export function markActive() {
  here = Date.now()
  try { if (usesPracticeAddress) sharedStore.set(ACTIVE, String(here)); else localStorage.setItem(ACTIVE, String(here)) } catch { /* private mode: this tab only */ }
}

/** The sign-in page explains why; forgotten at the next sign-in. */
export function rememberIdleSignOut() {
  try { if (usesPracticeAddress) sharedStore.set(SIGNED_OUT, '1'); else sessionStorage.setItem(SIGNED_OUT, '1') } catch { /* no explanation then */ }
}
export function forgetIdleSignOut() {
  try { if (usesPracticeAddress) sharedStore.set(SIGNED_OUT, ''); else sessionStorage.removeItem(SIGNED_OUT) } catch { /* nothing to forget */ }
}
export function wasIdleSignOut() {
  try { return (usesPracticeAddress ? sharedStore.get(SIGNED_OUT) : sessionStorage.getItem(SIGNED_OUT)) === '1' } catch { return false }
}
