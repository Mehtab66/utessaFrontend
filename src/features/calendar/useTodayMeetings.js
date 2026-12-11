import { useEffect, useState } from 'react'
import { calendarApi } from './calendarApi'

/** The signed-in person's own timed Google events today; connected is false when Google is not connected. */
export function useTodayMeetings() {
  const [state, setState] = useState({ connected: false, rows: [], loading: true })
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const status = await calendarApi.googleStatus()
        if (!status?.connected) { if (live) setState({ connected: false, rows: [], loading: false }); return }
        const from = new Date()
        from.setHours(0, 0, 0, 0)
        const to = new Date(from)
        to.setDate(to.getDate() + 1)
        const rows = await calendarApi.events(from.toISOString(), to.toISOString())
        if (live) setState({ connected: true, rows: (rows || []).filter((e) => !e.allDay), loading: false })
      } catch {
        if (live) setState({ connected: false, rows: [], loading: false })
      }
    })()
    return () => { live = false }
  }, [])
  return state
}
