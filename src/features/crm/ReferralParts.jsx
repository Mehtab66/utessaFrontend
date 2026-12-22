import { Card, DetailGrid } from './ui'

/* The look shared by a referral in our list (ReferralDetailPage) and one opened from a secure link (OutsideReferralPage). */

/** Where the referral is: done steps, the current one, and what is left. Narrow: only the current step is written out. */
export function ReferralPath({ steps, at, bad }) {
  const now = steps[at]
  return (
    <div className="@container">
      <ol className="m-0 flex list-none gap-1 p-0" aria-label="Progress">
        {steps.map((s, i) => (
          <li
            key={s.key}
            aria-current={i === at ? 'step' : undefined}
            className={`min-w-0 flex-1 border-t-[3px] text-[12.5px] leading-snug ${
              i === at
                ? bad ? 'border-danger-600 font-semibold text-danger-700' : 'border-brand-600 font-semibold text-brand-800'
                : i < at ? 'border-brand-600 text-mist-700' : 'border-mist-200 text-mist-500'
            }`}
          >
            <span className="sr-only @3xl:not-sr-only"><span className="block px-1 pt-2">{s.label}</span></span>
          </li>
        ))}
      </ol>
      {now && (
        <p aria-hidden="true" className="m-0 mt-2 text-[12.5px] text-mist-600 @3xl:hidden">
          Step {at + 1} of {steps.length}: <b className={`font-semibold ${bad ? 'text-danger-700' : 'text-brand-800'}`}>{now.label}</b>
        </p>
      )}
    </div>
  )
}

/** Two columns when there is room for them, whatever is open in the side menus. */
export function ReferralColumns({ children, side }) {
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">{children}</div>
        <div className="min-w-0 space-y-4">{side}</div>
      </div>
    </div>
  )
}

/** The reason first, then short groups. What nobody entered is one line, not a row of empty fields. */
export function ReferralFacts({ reason, groups }) {
  return (
    <Card title="Referral details" bodyClassName="p-0">
      <div className="px-5 py-4">
        <p className="m-0 text-[12.5px] font-medium text-mist-600">Reason</p>
        <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[14.5px] text-ink-950">{reason || 'Not entered'}</p>
      </div>
      {groups.map(([title, all]) => {
        const items = all.filter(Boolean)
        const missing = items.filter(([, value]) => !value).map(([label]) => label)
        const entered = items.filter(([, value]) => value)
        return (
          <section key={title} className="border-t border-mist-200 px-5 py-4">
            <h3 className="m-0 mb-2.5 text-[13px] font-semibold text-ink-950">{title}</h3>
            {entered.length > 0 && <DetailGrid items={entered} />}
            {missing.length > 0 && <p className={`m-0 text-[12.5px] text-mist-600 ${entered.length ? 'mt-3' : ''}`}>Not entered: {missing.join(', ')}</p>}
          </section>
        )
      })}
    </Card>
  )
}
