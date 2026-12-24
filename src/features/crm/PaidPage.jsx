import { useEffect, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { paidPages, permissionsFor } from '../../shared/security/roles'
import Icon from '../../shared/ui/Icon'
import PaidCrown from '../../shared/ui/PaidCrown'
import { TOUR_PAGES } from '../onboarding/tourPages'
import { looked } from '../workspace/suggestions'
import { Alert, Button } from './ui'

/** What the practice gains from each paid page. The text and points under it come from the guided tour. */
const HEADLINE = {
  'crm-dashboard': 'See your whole practice at a glance',
  'crm-call-desk': 'Know who is calling before you answer',
  'crm-phone': 'Voicemails and texts in one place',
  'crm-recalls': 'Win back missed visits',
  'crm-referral-reports': 'See who sends you the most patients',
  'crm-faxes': 'Every referral fax in one list',
  'crm-opportunities': 'Follow treatment plans and their value',
  'crm-appointments': 'Book and manage visits in Utessa',
  'crm-call-analytics': 'See how your calls are handled',
  'crm-targets': 'Set goals and watch progress',
  'crm-integrations': 'Connect your phone system',
}

/** Shown in place of a page that needs the paid plan. Nothing here loads or shows patient data. */
export default function PaidPage() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const { openPlans, startTrial, trialDays } = useOutletContext() || {}
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const page = paidPages(user?.role, user?.accessServices)
    .filter((i) => pathname === i.to || pathname.startsWith(`${i.to}/`))
    .sort((a, b) => b.to.length - a.to.length)[0]
  const about = TOUR_PAGES[page?.id]
  useEffect(() => { looked('crm') }, [])
  const canBuy = permissionsFor(user?.role).has('billing')
  async function start() {
    setBusy(true)
    setError('')
    try {
      await startTrial()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="mx-auto mt-6 max-w-[560px] rounded-[5px] border border-mist-200 bg-white px-7 py-7">
      <p className="m-0 flex items-center gap-1.5 text-[13px] font-semibold text-mist-700">
        <PaidCrown /> {page?.label || 'This page'} is part of the paid plan
      </p>
      <h1 className="m-0 mt-3 text-[22px] font-semibold leading-tight text-ink-950">{HEADLINE[page?.id] || page?.label || 'Paid page'}</h1>
      {about && <p className="m-0 mt-2 text-[14px] leading-relaxed text-mist-800">{about.text}</p>}
      {about && (
        <ul className="m-0 mt-4 list-none space-y-2 p-0">
          {about.points.map((p) => (
            <li key={p} className="flex items-start gap-2 text-[14px] text-ink-950">
              <Icon name="check" className="mt-0.5 h-4 w-4 text-brand-600" /> {p}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6">
        {canBuy && openPlans
          ? (
            <>
              <Alert>{error}</Alert>
              <div className="flex flex-wrap gap-2">
                {trialDays > 0 && <Button size="lg" disabled={busy} onClick={start}>{busy ? 'Starting…' : `Start ${trialDays}-day free trial`}</Button>}
                <Button size="lg" variant={trialDays > 0 ? 'secondary' : 'primary'} onClick={openPlans}>See plans</Button>
              </div>
              {trialDays > 0 && <p className="m-0 mt-3 text-[13px] text-mist-700">No card needed. After {trialDays} days you go back to the free account, and your data is kept. Each practice gets one trial.</p>}
            </>
          )
          : <p className="m-0 rounded-[5px] border border-mist-200 bg-mist-25 px-3 py-2.5 text-[13.5px] text-mist-800">Ask your practice owner to add this page.</p>}
      </div>
      <p className="m-0 mt-4 text-[13px] text-mist-600">Receiving and answering referrals stays free.</p>
    </section>
  )
}
