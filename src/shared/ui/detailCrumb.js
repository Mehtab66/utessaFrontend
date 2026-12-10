import { useEffect, useSyncExternalStore } from 'react'

/*
 * The last step of the top breadcrumb on a detail page (for example "Work › Projects › Open Westside clinic").
 * A detail page calls useDetailCrumb(name); the module top row shows it.
 */
let current = null
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())

export function useDetailCrumb(label) {
  useEffect(() => {
    current = label || null
    emit()
    return () => {
      current = null
      emit()
    }
  }, [label])
}

export function useCurrentDetailCrumb() {
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
    () => current,
  )
}
