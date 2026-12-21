import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { permissionsFor } from '../../shared/security/roles'
import { crm } from './crmApi'
import { PrivateStepsModal } from './PrivateStepsModal'
import { isOut, officeOf } from './referralShared'
import { Alert, AppLink, BarList, Button, Card, FormModal, Kpi, Loading, PageHeader, useAsync, useToast } from './ui'

const TIMES = [{
  hint: 'Business days. A referral counts as late after this time, and its owner gets a task.',
  fields: [
    { name: 'newDays', label: 'Answer a new incoming referral', type: 'number', min: 1, max: 30, required: true },
    { name: 'answerDays', label: 'Wait for a specialist’s answer', type: 'number', min: 1, max: 30, required: true },
    { name: 'scheduleDays', label: 'Accepted to visit date', type: 'number', min: 1, max: 60, required: true },
    { name: 'reportDays', label: 'Visit to report', type: 'number', min: 1, max: 60, required: true },
  ],
}]

/** The practice's own web form: on or off, the text on top, and its address. */
const webFormFields = (f) => [{
  hint: 'Offices without Utessa can send you referrals with this form. New ones arrive in Faxes.',
  fields: [
    f.problem && { name: 'problem', type: 'info', tone: 'warn', text: f.problem },
    { name: 'enabled', label: 'Accept referrals with the web form', type: 'checkbox', span: 2 },
    { name: 'intro', label: 'Text on top of the form', type: 'textarea', placeholder: 'Which patients you see, and which insurance you take' },
    { name: 'address', type: 'info', text: `Address: ${f.address}` },
    f.warning && { name: 'warning', type: 'info', tone: 'warn', text: f.warning },
  ].filter(Boolean),
}]

/** Last 90 days: what is late, how fast patients are booked, how many reports came back. */
export default function ReferralDashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const isAdmin = permissionsFor(user?.role).has('crmadmin')
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => crm.referralDashboard(), [])
  const [times, setTimes] = useState(null)
  const [webForm, setWebForm] = useState(null)
  const [steps, setSteps] = useState(null)

  async function edit(load, show) {
    try {
      show(await load())
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Referral dashboard"
        subtitle="Last 90 days."
        actions={isAdmin && (
          <>
            {!user?.referralsOnly && <Button variant="secondary" onClick={() => edit(crm.referralWebForm, setWebForm)}>Web form</Button>}
            <Button variant="secondary" onClick={() => edit(crm.referralPrivateSteps, setSteps)}>Private steps</Button>
            <Button variant="secondary" onClick={() => edit(crm.referralTimes, setTimes)}>Change time limits</Button>
          </>
        )}
      />
      <Alert>{error}</Alert>
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="Needs attention" value={data.attention.length} tone={data.attention.length ? 'red' : 'teal'} hint={data.attention.length ? 'Open the list' : 'Nothing is late'} onClick={() => navigate(`/app/crm/referrals?attention=1${data.attention.some(isOut) ? '' : '&tab=incoming'}`)} />
            <Kpi label="Received and booked" value={data.bookedPercent == null ? '—' : `${data.bookedPercent}%`} tone="gray" hint={`Of ${data.receivedCount} received`} />
            <Kpi label="Days to schedule" value={data.daysToSchedule ?? '—'} tone="gray" hint={data.scheduledCount ? `Average of ${data.scheduledCount}` : 'No visits booked yet'} />
            <Kpi label="Reports back" value={data.reportsBackPercent == null ? '—' : `${data.reportsBackPercent}%`} tone="gray" hint={`Of ${data.seenCount} patients seen`} />
          </div>
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Card title="Needs attention" bodyClassName="p-0">
              {data.attention.length === 0 ? <p className="m-0 px-5 py-6 text-sm text-mist-600">Nothing is late.</p> : (
                <ul className="m-0 list-none p-0">
                  {data.attention.slice(0, 12).map((r) => (
                    <li key={r.id} className="grid gap-1 border-b border-mist-100 px-5 py-3 text-[13.5px] last:border-0 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,.8fr)] sm:items-center sm:gap-3">
                      <div className="min-w-0">
                        <AppLink to={`/app/crm/referrals/${r.id}`} className="font-semibold text-brand-700">{r.patientName}</AppLink>
                        <p className="m-0 truncate text-[12.5px] text-mist-600">{isOut(r) ? 'To' : 'From'} {officeOf(r)}</p>
                      </div>
                      <span className="text-danger-700">{r.nextStep}</span>
                      <span className="text-mist-700">{r.assignedName || 'Nobody'}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Why offices decline">
              <BarList rows={data.declineReasons.map((x) => ({ label: x.reason, value: x.count }))} />
            </Card>
          </div>
        </>
      )}
      <FormModal
        open={Boolean(times)}
        title="Time limits"
        sections={TIMES}
        initial={times}
        size="md"
        onClose={() => setTimes(null)}
        onSubmit={async (v) => {
          await crm.saveReferralTimes(Object.fromEntries(TIMES[0].fields.map((f) => [f.name, Number(v[f.name])])))
          setTimes(null)
          toast('Saved. New steps use these limits.')
          reload()
        }}
      />
      <FormModal
        open={Boolean(webForm)}
        title="Web form for other offices"
        sections={webForm ? webFormFields(webForm) : []}
        initial={webForm && { enabled: webForm.enabled, intro: webForm.intro || '' }}
        size="md"
        onClose={() => setWebForm(null)}
        extraFooter={<Button variant="secondary" className="mr-auto" onClick={() => navigator.clipboard.writeText(webForm.address).then(() => toast('Address copied'), () => toast('Could not copy. Select the address and copy it.', 'error'))}>Copy address</Button>}
        onSubmit={async (v) => {
          await crm.saveReferralWebForm({ enabled: Boolean(v.enabled), intro: v.intro || null })
          setWebForm(null)
          toast(v.enabled ? 'Saved. The web form is on.' : 'Saved. The web form is off.')
        }}
      />
      {steps && <PrivateStepsModal steps={steps} onClose={() => setSteps(null)} onSaved={() => { setSteps(null); toast('Saved'); reload() }} />}
      {toastNode}
    </div>
  )
}
