import UiIcon from '../../shared/ui/Icon'
import { Character } from './TourCharacters'

/*
 * Illustrated header for the guided tour card: a small picture of the kind of page being shown
 * (table, board, calendar…) on a gradient in the module's colour, with team avatars pointing at it.
 * Drawn with plain elements, so it always matches the app's colours. Styles: index.css "Guided tour".
 */

const ART_BY_PAGE = {
  board: ['crm-opportunities', 'pm-projects', 'pm-workload'],
  calendar: ['crm-appointments', 'tc-schedule', 'tc-timeoff', 'social', 'pm-calendar', 'pm-compliance', 'tc-policies'],
  chart: ['crm-dashboard', 'crm-call-analytics', 'crm-targets', 'mkt-overview', 'pm-reports', 'tc-payroll', 'tc-attendance'],
  list: ['crm-tasks', 'crm-recalls', 'creds-trackers', 'staff-onboarding', 'training', 'pm-my-tasks', 'pm-checklists', 'pm-approvals', 'pm-handovers', 'tc-timesheet'],
  phone: ['crm-call-desk', 'crm-phone'],
  clock: ['timeclock', 'tc-team'],
  settings: ['crm-integrations', 'mkt-settings', 'tc-settings', 'pm-settings', 'vendor-specialties', 'mkt-audiences'],
  upload: ['staff-import', 'creds-import', 'docvault', 'resources'],
  search: ['cms'],
  message: ['email', 'mkt-automations', 'mkt-reviews', 'agents'],
}
const KIND = Object.fromEntries(Object.entries(ART_BY_PAGE).flatMap(([kind, ids]) => ids.map((id) => [id, kind])))
export const artFor = (pageId) => KIND[pageId] || 'table'

/*
 * People appear only where a page is about people working together (calls, messages, booking, patients, staff).
 * Settings, reports, uploads and search pages show the page picture alone.
 */
const PEOPLE_BY_KIND = { intro: 3, phone: 2, message: 2, calendar: 2, board: 2, clock: 1 }
/* Table and list pages that are about people get one person. */
const PEOPLE_PAGES = new Set([
  'crm-leads', 'crm-patients', 'crm-referrals', 'crm-recalls', 'crm-tasks', 'creds', 'creds-privileges', 'staff', 'staff-onboarding',
  'training', 'leads', 'tc-attendance-team', 'tc-approvals', 'pm-handovers', 'pm-my-tasks',
])
export function peopleCount(kind, pageId) {
  if (kind in PEOPLE_BY_KIND) return PEOPLE_BY_KIND[kind]
  return (kind === 'table' || kind === 'list') && PEOPLE_PAGES.has(pageId) ? 1 : 0
}

/*
 * Where people stand: a few layouts per head-count, picked by step so they move around from step to step.
 * side = the edge they walk in from (also where their pointer faces).
 */
const SPOTS = {
  1: [
    [{ style: { left: 8, top: 18 }, side: 'left' }],
    [{ style: { right: 8, top: 18 }, side: 'right' }],
    [{ style: { right: 16, bottom: 10 }, side: 'right' }],
    [{ style: { left: 14, bottom: 10 }, side: 'left' }],
  ],
  2: [
    [{ style: { left: 8, top: 16 }, side: 'left' }, { style: { right: 8, bottom: 12 }, side: 'right' }],
    [{ style: { right: 10, top: 14 }, side: 'right' }, { style: { left: 12, bottom: 12 }, side: 'left' }],
    [{ style: { left: '30%', top: 2 }, side: 'top' }, { style: { right: 8, top: 70 }, side: 'right' }],
  ],
  3: [
    [{ style: { left: 58, top: 4 }, side: 'top' }, { style: { right: 70, top: 4 }, side: 'top' }, { style: { left: '44%', bottom: 8 }, side: 'bottom' }],
    [{ style: { left: 6, top: 60 }, side: 'left' }, { style: { left: '42%', top: 2 }, side: 'top' }, { style: { right: 6, top: 60 }, side: 'right' }],
  ],
}
const POINTER = { left: 'right', right: 'left', top: 'down', bottom: 'up' }

const GREEN = '#1FA971'
const SUN = '#F4B81B'
const IRIS = '#6D74C9'
const d = (ms) => ({ animationDelay: `${ms}ms` })

function Table({ color }) {
  const rows = [[SUN, 78], [GREEN, 55], [GREEN, 36]]
  return (
    <>
      <span className="ta-head" style={{ background: color }} />
      {rows.map(([tone, w], i) => (
        <div key={i} className="ta-row" style={d(100 + i * 90)}>
          <span className="ta-line" style={{ width: 46 - i * 6 }} />
          <span className="ta-dot" />
          <span className="ta-bar"><i style={{ width: `${w}%`, background: color, ...d(260 + i * 110) }} /></span>
          <span className="ta-cell" style={{ background: tone }} />
        </div>
      ))}
    </>
  )
}

function Board({ color }) {
  const cols = [['#9DA2C0', 3], [color, 2], [GREEN, 2]]
  return (
    <div className="ta-board">
      {cols.map(([tone, n], c) => (
        <div key={c} className="ta-col">
          <span className="ta-chip" style={{ background: tone }} />
          {Array.from({ length: n }).map((_, i) => (
            <span key={i} className="ta-card" style={d(120 + c * 110 + i * 70)}><i style={{ width: `${72 - i * 20}%` }} /></span>
          ))}
        </div>
      ))}
    </div>
  )
}

function Calendar({ color }) {
  const events = { 2: color, 5: SUN, 9: IRIS, 11: color, 16: GREEN, 19: color }
  return (
    <>
      <span className="ta-head" style={{ background: color }} />
      <div className="ta-cal">
        {Array.from({ length: 21 }).map((_, i) => (
          <span key={i} className="ta-day" style={d(60 + i * 18)}>
            {events[i] && <i style={{ background: events[i] }} />}
          </span>
        ))}
      </div>
    </>
  )
}

function Chart({ color }) {
  const bars = [36, 52, 44, 66, 58, 82, 72]
  return (
    <>
      <div className="ta-kpis">
        {[color, SUN, GREEN].map((c, i) => (
          <span key={i} className="ta-kpi" style={d(80 + i * 80)}><b style={{ background: c }} /><i /></span>
        ))}
      </div>
      <div className="ta-chart">
        {bars.map((h, i) => <span key={i} style={{ height: `${h}%`, background: i === 5 ? color : `${color}55`, ...d(200 + i * 60) }} />)}
      </div>
    </>
  )
}

function List({ color }) {
  return (
    <>
      <span className="ta-head" style={{ background: color }} />
      {[true, true, false].map((done, i) => (
        <div key={i} className="ta-row" style={d(100 + i * 90)}>
          <span className={`ta-check ${done ? 'is-done' : ''}`}>{done && <UiIcon name="check" className="h-2.5 w-2.5" />}</span>
          <span className={`ta-line ${done ? 'is-done' : ''}`} style={{ width: `${62 - i * 10}%` }} />
          <span className="ta-cell" style={{ background: done ? GREEN : SUN }} />
        </div>
      ))}
    </>
  )
}

function Phone({ color }) {
  return (
    <div className="ta-phone">
      <span className="ta-ring" style={{ borderColor: color }}><span className="ta-face" style={{ background: color }} /></span>
      <div className="ta-phone-text">
        <span className="ta-line" style={{ width: 90 }} />
        <span className="ta-line" style={{ width: 60, opacity: 0.6 }} />
        <div className="ta-wave">{[40, 70, 100, 60, 85, 45].map((h, i) => <i key={i} style={{ height: `${h}%`, background: color, ...d(i * 90) }} />)}</div>
      </div>
      <span className="ta-callbtn" style={{ background: GREEN }}><UiIcon name="phone" className="h-3.5 w-3.5" /></span>
    </div>
  )
}

function Clock({ color }) {
  return (
    <div className="ta-clock">
      <div>
        <div className="ta-time">08:02</div>
        <span className="ta-pill" style={{ background: GREEN }}>Clocked in</span>
      </div>
      <div className="ta-week">{[70, 88, 62, 92, 30].map((h, i) => <span key={i} style={{ height: `${h}%`, background: i === 4 ? '#DEE1EE' : color, ...d(150 + i * 70) }} />)}</div>
    </div>
  )
}

function Settings({ color }) {
  return (
    <>
      <span className="ta-head" style={{ background: color }} />
      {[true, false, true].map((on, i) => (
        <div key={i} className="ta-row" style={d(100 + i * 90)}>
          <span className="ta-line" style={{ width: `${55 - i * 8}%` }} />
          <span className={`ta-toggle ${on ? 'is-on' : ''}`} style={on ? { background: color } : undefined}><i /></span>
        </div>
      ))}
    </>
  )
}

function Upload({ color }) {
  return (
    <div className="ta-upload">
      {[color, SUN, IRIS].map((c, i) => (
        <span key={i} className="ta-file" style={d(100 + i * 90)}><b style={{ background: c }} /><i /><i /></span>
      ))}
      <span className="ta-upbtn" style={{ background: color }}><UiIcon name="upload" className="h-4 w-4" /></span>
    </div>
  )
}

function Search({ color }) {
  return (
    <>
      <div className="ta-search"><UiIcon name="search" className="h-3 w-3" /><span className="ta-line" style={{ width: 70 }} /></div>
      {[0, 1].map((i) => (
        <div key={i} className="ta-row" style={d(160 + i * 100)}>
          <span className="ta-dot" />
          <span className="ta-line" style={{ width: `${55 - i * 10}%` }} />
          <span className="ta-add" style={{ color, borderColor: color }}>+ Add</span>
        </div>
      ))}
    </>
  )
}

function Message({ color }) {
  return (
    <div className="ta-msg">
      <span className="ta-bubble" style={d(100)}><i style={{ width: '80%' }} /><i style={{ width: '55%' }} /></span>
      <span className="ta-bubble is-me" style={{ background: color, ...d(300) }}><i style={{ width: '70%' }} /></span>
      <span className="ta-stars" style={d(500)}>★★★★★</span>
    </div>
  )
}

function Modules({ mods }) {
  return (
    <>
      <span className="ta-head" style={{ background: 'var(--color-brand-600)' }} />
      {mods.slice(0, 3).map((m, i) => (
        <div key={m.name} className="ta-row" style={d(100 + i * 90)}>
          <span className="ta-dot" style={{ background: m.color }} />
          <span className="ta-label">{m.name}</span>
          <span className="ta-bar"><i style={{ width: '100%', background: m.color, ...d(260 + i * 130) }} /></span>
          <span className="ta-cell ta-cell-text" style={{ background: GREEN }}>Ready</span>
        </div>
      ))}
    </>
  )
}

const BODY = { table: Table, board: Board, calendar: Calendar, chart: Chart, list: List, phone: Phone, clock: Clock, settings: Settings, upload: Upload, search: Search, message: Message }

/** kind: a page kind from artFor, or "intro" / "done". */
export default function TourArt({ kind, color, mods = [], cast = ['frontdesk', 'doctor', 'manager'], stepKey, pageId }) {
  const Body = BODY[kind]
  const count = Math.min(cast.length, peopleCount(kind, pageId))
  const layouts = SPOTS[count] || []
  const spots = layouts.length ? layouts[(Number(stepKey) || 0) % layouts.length] : []
  return (
    <div className="ta-art" style={{ '--ta-color': color }}>
      <div key={stepKey} className="ta-inner">
        {kind === 'done' ? (
          <div className="ta-done">
            {['#FFD23F', '#8FEAEE', '#ABB1EA', GREEN, '#F9C4BE', '#FFD23F', '#8FEAEE', '#ABB1EA'].map((c, i) => (
              <span key={i} className="ta-confetti" style={{ background: c, '--a': `${i * 45}deg`, ...d(i * 40) }} />
            ))}
            <span className="ta-done-badge"><UiIcon name="check" className="h-8 w-8" /></span>
          </div>
        ) : (
          <>
            <div className="ta-window">{kind === 'intro' ? <Modules mods={mods} /> : <Body color={color} />}</div>
            {/* the people who use this page most (only on pages about people); they walk in and drift around */}
            {spots.map((spot, i) => (
              <Character
                key={`${stepKey}-${i}`}
                who={cast[i]}
                className={`${i === 0 ? 'ta-lead ' : ''}ta-from-${spot.side} ta-drift-${(i + (Number(stepKey) || 0)) % 3}`}
                style={{ ...spot.style, '--ta-delay': `${0.15 + i * 0.12}s` }}
                pointer={POINTER[spot.side]}
              />
            ))}
          </>
        )}
      </div>
    </div>
  )
}
