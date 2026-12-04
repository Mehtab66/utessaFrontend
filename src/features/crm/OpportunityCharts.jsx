import { useState } from 'react'

/*
 * Charts for the Opportunities report, drawn in the Utessa brand palette and meant to sit inside
 * the shared <Card>. Every chart keeps labels/legends next to its marks and has a hover state,
 * so identity never depends on color alone.
 */

// Stage families — validated categorical order (dataviz validate_palette: all checks pass, light mode)
export const STAGE_GROUPS = [
  { key: 'EARLY', label: 'Inquiry & qualified', color: '#575DAE', stages: ['INQUIRY', 'QUALIFIED'] },
  { key: 'CONSULT', label: 'Consult', color: '#22A8AF', stages: ['CONSULT_SCHEDULED', 'CONSULT_COMPLETED'] },
  { key: 'PRESENTED', label: 'Treatment presented', color: '#D69508', stages: ['TREATMENT_PRESENTED'] },
  { key: 'WON', label: 'Won', color: '#12805C', stages: ['WON'] },
  { key: 'LOST', label: 'Lost', color: '#C4321F', stages: ['LOST'] },
]

const INK = '#11143A'
const MUTED = '#727799'
const GRID = '#ECEEF6'
const TEAL = '#1E8E94'

function Tip({ tip }) {
  if (!tip) return null
  return (
    <div
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[5px] bg-ink-950 px-2.5 py-1.5 text-[12px] text-white shadow-[0_8px_20px_-6px_rgba(17,20,58,0.4)]"
      style={{ left: tip.x, top: `calc(${tip.y} - 10px)` }}
    >
      {tip.title && <div className="font-semibold">{tip.title}</div>}
      <div className="text-mist-200">{tip.text}</div>
    </div>
  )
}

/** Tiny trend line for a tile (no axes). */
function Sparkline({ values, color }) {
  if (values.length < 2) return <div className="h-9" />
  const max = Math.max(1, ...values)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 34 - (v / max) * 30])
  const line = pts.map(([x, y]) => `${x},${y}`).join(' ')
  return (
    <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="h-9 w-full" aria-hidden="true">
      <polygon points={`0,36 ${line} 100,36`} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

/** Headline tile: label, big value, note and a sparkline (or a custom footer). */
export function StatTile({ label, value, note, trend, footer, color = TEAL, onClick }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex h-full w-full flex-col rounded-[5px] border border-mist-200 bg-white p-4 text-left ${onClick ? 'transition hover:border-mist-300 hover:shadow-[0_6px_16px_-8px_rgba(17,20,58,0.25)] focus-visible:outline-2 focus-visible:outline-brand-500' : ''}`}
    >
      <div className="text-[13px] font-medium text-mist-600">{label}</div>
      <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.03em] text-ink-950">{value}</div>
      {note && <div className="mt-1.5 text-[12.5px] text-mist-500">{note}</div>}
      <div className="mt-auto w-full pt-3">{footer || <Sparkline values={trend || []} color={color} />}</div>
    </Tag>
  )
}

/** A few lines over time (one axis), with a hover column readout and a legend. */
export function TrendLines({ labels, series }) {
  const [hover, setHover] = useState(null)
  if (!labels.length) return <p className="m-0 py-10 text-center text-sm text-mist-500">No history yet.</p>
  const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.15
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const inset = 26
  const x = (i) => PAD.l + (labels.length === 1 ? iw / 2 : inset + (i / (labels.length - 1)) * (iw - inset * 2))
  const y = (v) => PAD.t + ih - (v / max) * ih
  const base = PAD.t + ih
  return (
    <div>
      <div className="mb-1 flex min-h-5 flex-wrap items-center justify-end gap-x-4 gap-y-1 text-[12px]">
        {series.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5 text-mist-700">
            <span className="h-[3px] w-3.5 rounded-full" style={{ background: s.color }} />
            {s.label}
            {hover != null && <b className="font-semibold text-ink-950">{s.values[hover]}</b>}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Trend over time" onMouseLeave={() => setHover(null)}>
        {[0.33, 0.66, 1].map((t) => <line key={t} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih * (1 - t)} y2={PAD.t + ih * (1 - t)} stroke={GRID} strokeDasharray="2 4" />)}
        <line x1={PAD.l} x2={W - PAD.r} y1={base} y2={base} stroke={GRID} />
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={base} stroke="#C6CADF" strokeDasharray="3 3" />}
        {series.map((s) => (
          <g key={s.label}>
            <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3.5} fill="#fff" stroke={s.color} strokeWidth="2" />
            ))}
          </g>
        ))}
        {labels.map((l, i) => (
          <g key={l} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - iw / labels.length / 2} y={PAD.t - 10} width={iw / labels.length} height={ih + 30} fill="transparent" />
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? INK : MUTED}>{l}</text>
          </g>
        ))}
      </svg>
    </div>
  )
}

/** Segmented half-ring gauge (0–100) with the value in the middle. */
export function SegmentGauge({ value, caption, stats }) {
  const v = Math.max(0, Math.min(100, value || 0))
  const segs = 24
  const lit = Math.round((v / 100) * segs)
  const r = 78
  const cx = 100
  const cy = 96
  const gapDeg = 2.2
  const span = 180 / segs
  const arc = (i) => {
    const a0 = Math.PI - ((i * span + gapDeg / 2) * Math.PI) / 180
    const a1 = Math.PI - (((i + 1) * span - gapDeg / 2) * Math.PI) / 180
    const p = (a, rr) => [cx + rr * Math.cos(a), cy - rr * Math.sin(a)]
    const [x0, y0] = p(a0, r)
    const [x1, y1] = p(a1, r)
    const [x2, y2] = p(a1, r - 20)
    const [x3, y3] = p(a0, r - 20)
    return `M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1} L${x2},${y2} A${r - 20},${r - 20} 0 0 0 ${x3},${y3} Z`
  }
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-[300px]">
        <svg viewBox="0 0 200 104" className="w-full" role="img" aria-label={`${caption}: ${v}%`}>
          {Array.from({ length: segs }, (_, i) => (
            <path key={i} d={arc(i)} fill={i < lit ? TEAL : GRID} />
          ))}
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <div className="text-[34px] font-semibold leading-none tracking-[-0.04em] text-ink-950">{v}%</div>
          <div className="mt-1 text-[12px] text-mist-500">{caption}</div>
        </div>
      </div>
      <div className="mt-4 grid w-full grid-cols-3 divide-x divide-mist-100 rounded-[5px] bg-mist-25 py-2.5 text-center">
        {stats.map((s) => (
          <div key={s.label} className="px-2">
            <div className="text-[16px] font-semibold" style={{ color: s.color || INK }}>{s.value}</div>
            <div className="text-[11.5px] text-mist-500">{s.label}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Donut with gaps between slices, hover readout in the middle, legend chips underneath. */
export function Donut({ slices, centerLabel }) {
  const [hover, setHover] = useState(null)
  const total = slices.reduce((s, x) => s + x.value, 0)
  const shown = slices.filter((s) => s.value > 0)
  const r = 54
  const sw = 18
  const c = 2 * Math.PI * r
  let offset = 0
  const active = shown.find((s) => s.label === hover)
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg viewBox="0 0 140 140" className="h-[176px] w-[176px]" role="img" aria-label={`${centerLabel}: ${total}`}>
          <circle cx="70" cy="70" r={r} fill="none" stroke={GRID} strokeWidth={sw} />
          {total > 0 && shown.map((s) => {
            const len = (s.value / total) * c
            const gap = shown.length > 1 ? 4 : 0
            const el = (
              <circle
                key={s.label}
                cx="70" cy="70" r={r} fill="none"
                stroke={s.color}
                strokeWidth={hover === s.label ? sw + 4 : sw}
                strokeDasharray={`${Math.max(len - gap, 0.5)} ${c}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
                className="cursor-pointer transition-[stroke-width]"
                onMouseEnter={() => setHover(s.label)}
                onMouseLeave={() => setHover(null)}
              />
            )
            offset += len
            return el
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[24px] font-semibold leading-none text-ink-950">{active ? active.value : total}</span>
          <span className="mt-1 max-w-[96px] truncate text-[11.5px] text-mist-500">{active ? active.label : centerLabel}</span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {slices.map((s) => (
          <span
            key={s.label}
            onMouseEnter={() => setHover(s.label)}
            onMouseLeave={() => setHover(null)}
            className={`inline-flex items-center gap-1.5 rounded-[5px] border px-2 py-1 text-[12px] transition-colors ${hover === s.label ? 'border-mist-300 bg-mist-50' : 'border-mist-100 bg-white'}`}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            <span className="text-mist-700">{s.label}</span>
            <b className="font-semibold text-ink-950">{total ? Math.round((s.value / total) * 100) : 0}%</b>
          </span>
        ))}
      </div>
    </div>
  )
}

const W = 520
const H = 220
const PAD = { l: 14, r: 14, t: 30, b: 28 }

/** Area chart: soft fill under the line, value printed above each point. */
export function AreaChart({ points, format = (v) => v, color = TEAL }) {
  const [hover, setHover] = useState(null)
  if (!points.length) return <p className="m-0 py-10 text-center text-sm text-mist-500">Add decision dates to see a forecast.</p>
  const max = Math.max(1, ...points.map((p) => p.value)) * 1.1
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const inset = 34
  const x = (i) => PAD.l + (points.length === 1 ? iw / 2 : inset + (i / (points.length - 1)) * (iw - inset * 2))
  const y = (v) => PAD.t + ih - (v / max) * ih
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')
  const base = PAD.t + ih
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Forecast per month" onMouseLeave={() => setHover(null)}>
      {[0.33, 0.66, 1].map((t) => <line key={t} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih * (1 - t)} y2={PAD.t + ih * (1 - t)} stroke={GRID} strokeDasharray="2 4" />)}
      <line x1={PAD.l} x2={W - PAD.r} y1={base} y2={base} stroke={GRID} />
      <polygon points={`${x(0)},${base} ${line} ${x(points.length - 1)},${base}`} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <g key={p.label} onMouseEnter={() => setHover(i)}>
          <rect x={x(i) - 30} y={PAD.t - 20} width="60" height={ih + 40} fill="transparent" />
          {hover === i && <line x1={x(i)} x2={x(i)} y1={y(p.value)} y2={base} stroke={color} strokeDasharray="3 3" opacity="0.6" />}
          <circle cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4.5} fill="#fff" stroke={color} strokeWidth="2.5" />
          <text x={x(i)} y={y(p.value) - 12} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={INK} stroke="#fff" strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">{format(p.value)}</text>
          <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? INK : MUTED}>{p.label}</text>
        </g>
      ))}
    </svg>
  )
}

/** Single-series columns (activity per day/week) with a hover readout and a few axis labels. */
export function ActivityColumns({ buckets, unit = 'activities' }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...buckets.map((b) => b.value))
  const every = Math.ceil(buckets.length / 6) // keep about 6 labels on the axis
  return (
    <div>
      <div className="mb-2 flex h-5 items-baseline justify-between text-[12.5px]">
        <span className="text-mist-600">{hover != null ? buckets[hover].long : 'Activity over time'}</span>
        <span className="font-semibold text-ink-950">{hover != null ? `${buckets[hover].value} ${unit}` : ''}</span>
      </div>
      <div className="flex h-[150px] items-end gap-[3px]" onMouseLeave={() => setHover(null)}>
        {buckets.map((b, i) => (
          <div key={b.long} className="flex h-full min-w-0 flex-1 cursor-pointer items-end" onMouseEnter={() => setHover(i)}>
            <div
              className="w-full rounded-t-[3px] transition-colors"
              style={{ height: b.value ? `${Math.max(4, (b.value / max) * 100)}%` : 2, background: b.value ? (hover === i ? '#155C62' : TEAL) : GRID }}
            />
          </div>
        ))}
      </div>
      <div className="relative mt-1.5 h-5 border-t border-mist-100">
        {buckets.map((b, i) => (i % every === 0 ? (
          <span
            key={b.long}
            className="absolute top-1.5 -translate-x-1/2 whitespace-nowrap text-[10.5px] text-mist-500"
            style={{ left: `${((i + 0.5) / buckets.length) * 100}%` }}
          >
            {b.label}
          </span>
        ) : null))}
      </div>
    </div>
  )
}

/** Stacked columns with rounded tops and a 2px gap between segments; total above each column. */
export function StackedBars({ columns, series }) {
  const [tip, setTip] = useState(null)
  if (!columns.length) return <p className="m-0 py-10 text-center text-sm text-mist-500">Add decision dates to see this chart.</p>
  const totals = columns.map((c) => series.reduce((s, ser) => s + (c.values[ser.key] || 0), 0))
  const max = Math.max(1, ...totals) * 1.15
  const iw = W - PAD.l - PAD.r
  const ih = H - PAD.t - PAD.b
  const band = iw / columns.length
  const bw = Math.min(34, band * 0.42)
  const y = (v) => PAD.t + ih - (v / max) * ih
  const base = PAD.t + ih
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Opportunities per month by stage">
        {[0.33, 0.66, 1].map((t) => <line key={t} x1={PAD.l} x2={W - PAD.r} y1={PAD.t + ih * (1 - t)} y2={PAD.t + ih * (1 - t)} stroke={GRID} strokeDasharray="2 4" />)}
        <line x1={PAD.l} x2={W - PAD.r} y1={base} y2={base} stroke={GRID} />
        {columns.map((c, ci) => {
          const cx = PAD.l + band * ci + band / 2
          const segs = series.filter((s) => c.values[s.key])
          let acc = 0
          return (
            <g key={c.label}>
              <rect x={cx - bw / 2 - 6} y={PAD.t} width={bw + 12} height={ih} rx="5" fill="#FAFBFE" />
              {segs.map((ser, si) => {
                const v = c.values[ser.key]
                const y0 = y(acc)
                acc += v
                const y1 = y(acc)
                const isTop = si === segs.length - 1
                const h = Math.max(y0 - y1 - (isTop ? 0 : 2), 1)
                return (
                  <path
                    key={ser.key}
                    d={isTop
                      ? `M${cx - bw / 2},${y1 + h} V${y1 + 5} Q${cx - bw / 2},${y1} ${cx - bw / 2 + 5},${y1} H${cx + bw / 2 - 5} Q${cx + bw / 2},${y1} ${cx + bw / 2},${y1 + 5} V${y1 + h} Z`
                      : `M${cx - bw / 2},${y1} H${cx + bw / 2} V${y1 + h} H${cx - bw / 2} Z`}
                    fill={ser.color}
                    className="cursor-pointer"
                    onMouseEnter={() => setTip({ x: `${(cx / W) * 100}%`, y: `${(y1 / H) * 100}%`, title: `${c.label} · ${ser.label}`, text: `${v} ${v === 1 ? 'opportunity' : 'opportunities'}` })}
                  />
                )
              })}
              <text x={cx} y={y(totals[ci]) - 8} textAnchor="middle" fontSize="12" fontWeight="600" fill={INK}>{totals[ci]}</text>
              <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={MUTED}>{c.label}</text>
            </g>
          )
        })}
      </svg>
      <Tip tip={tip} />
      <div className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[12px] text-mist-700">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />{s.label}
          </span>
        ))}
      </div>
    </div>
  )
}
