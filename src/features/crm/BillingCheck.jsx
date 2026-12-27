import { useEffect, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { crm } from './crmApi'
import { fmtDate } from './ui'

const STYLE = {
  GREEN: ['border-brand-100 bg-brand-50 text-brand-800', 'check'],
  YELLOW: ['border-sun-100 bg-sun-50 text-sun-700', 'alert'],
  RED: ['border-danger-200 bg-danger-50 text-danger-600', 'alert'],
  UNSURE: ['border-mist-200 bg-mist-50 text-mist-800', 'info'],
  SETUP: ['border-mist-200 bg-mist-50 text-mist-800', 'info'],
}

/**
 * "Can we bill this visit?" while booking: is the provider approved with the patient's insurance on that day.
 * It only warns, so a check that fails must never stop the booking. visit: what the server needs, see BillingCheckRequest.
 * onPick: put another, approved provider in the form.
 */
export default function BillingCheck({ visit, onPick, className = '' }) {
  const [answer, setAnswer] = useState(null)
  const body = JSON.stringify(visit)
  const ready = Boolean((visit.patientId || visit.insurancePayer) && visit.visitOn)

  useEffect(() => {
    if (!ready) {
      setAnswer(null)
      return undefined
    }
    let alive = true
    const timer = setTimeout(() => {
      crm.billingCheck(JSON.parse(body))
        .then((a) => alive && setAnswer(a))
        // Not part of the plan or the role: nothing to show. Anything else: say so, and booking goes on
        .catch((e) => alive && setAnswer([402, 403, 404].includes(e.status) ? null : { level: 'UNSURE', message: 'Could not check the insurance approval. You can still book.', approved: [] }))
    }, 350)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [body, ready])

  if (!ready || !answer || !STYLE[answer.level]) return null
  const [style, icon] = STYLE[answer.level]
  return (
    <div role="status" className={`flex items-start gap-2 rounded-[5px] border px-3.5 py-3 text-[13px] ${style} ${className}`}>
      <Icon name={icon} className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">
        <p className="m-0 font-semibold">{answer.message}</p>
        {answer.approved.length > 0 && (
          <p className="m-0 mt-1 text-navy">
            Approved with {answer.payer}:{' '}
            {answer.approved.map((p, i) => (
              <span key={p.name}>
                {i > 0 && ', '}
                {onPick
                  ? <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => onPick(p.name)}>{p.label}</button>
                  : <b className="font-semibold">{p.label}</b>}
              </span>
            ))}
            {answer.moreApproved > 0 && ` and ${answer.moreApproved} more`}
          </p>
        )}
        {(answer.detail || answer.updatedOn) && (
          <p className="m-0 mt-1 text-[12px] text-mist-700">{[answer.detail, answer.updatedOn && `Record last changed ${fmtDate(answer.updatedOn)}`].filter(Boolean).join(' · ')}</p>
        )}
      </div>
    </div>
  )
}
