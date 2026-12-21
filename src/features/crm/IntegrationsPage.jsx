import { useEffect, useState } from 'react'
import Icon from '../../shared/ui/Icon'
import { useAuth } from '../../shared/auth/AuthContext'
import { permissionsFor } from '../../shared/security/roles'
import { EHR_PROVIDERS, PHONE_PROVIDERS, crm } from './crmApi'
import { Alert, Button, Card, Field, Loading, PageHeader, Pill, fmtDateTime, formatPhone, useAsync, useToast } from './ui'
import { useRingCentralPhone } from './RingCentralPhone'

const STATUS = {
  NOT_CONNECTED: ['gray', 'Not connected'],
  PENDING: ['amber', 'Connection requested'],
  CONNECTED: ['green', 'Connected'],
  ERROR: ['red', 'Error'],
  DISABLED: ['gray', 'Disabled'],
}

export default function IntegrationsPage() {
  const { user } = useAuth()
  const canEdit = permissionsFor(user?.role).has('crmadmin')
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => crm.integrations(), [])
  const phone = data?.find((i) => i.kind === 'PHONE')
  const ehr = data?.find((i) => i.kind === 'EHR')

  return (
    <div>
      <PageHeader
        title="Integrations"
        subtitle="Connect your phone system for caller ID & call logging, and your EHR to sync patients and appointments."
      />
      <Alert>{error}</Alert>
      <Alert tone="info">
        Live connectors are being rolled out. Save your preferences now — Utessa marks the connection as requested and
        queues new patients and appointments so nothing is missed when the link goes live. Credentials are never stored on this page.
      </Alert>
      {!canEdit && <Alert tone="warn">Only owners, admins and office managers can change integration settings.</Alert>}
      <RingCentralCard canEdit={canEdit} toast={toast} />
      <InsuranceChecksCard canEdit={canEdit} toast={toast} />
      {loading && <Loading />}
      {data && (
        <div className="grid gap-4 xl:grid-cols-2">
          <IntegrationCard
            integration={phone}
            canEdit={canEdit}
            title="Phone system"
            icon="phone"
            description="Inbound calls pop the matching patient or lead on the Call desk, outbound calls are click-to-dial, and every call is logged to the timeline."
            providers={PHONE_PROVIDERS}
            settingsFields={[
              { name: 'mainNumber', label: 'Main practice number', type: 'tel' },
              { name: 'accountId', label: 'Account / tenant ID' },
              { name: 'screenPop', label: 'Open caller record automatically (screen-pop)', type: 'checkbox' },
              { name: 'logCallsAutomatically', label: 'Log every call to the patient timeline', type: 'checkbox' },
              { name: 'createLeadForUnknownCallers', label: 'Create a lead for unknown callers', type: 'checkbox' },
              { name: 'recordCalls', label: 'Attach call recordings (requires consent notice)', type: 'checkbox' },
              { name: 'smsEnabled', label: 'Enable two-way SMS (TCPA consent enforced)', type: 'checkbox' },
            ]}
            capabilities={['Caller ID screen-pop', 'Click-to-call', 'Automatic call logging', 'Missed-call follow-up tasks', 'Two-way SMS']}
            onSaved={() => {
              toast('Phone system preferences saved')
              reload()
            }}
          />
          <IntegrationCard
            integration={ehr}
            canEdit={canEdit}
            title="EHR / practice management"
            icon="stethoscope"
            description="Look up existing patients in the EHR, create new patients automatically when a lead converts, and push appointments booked in the CRM."
            providers={EHR_PROVIDERS}
            settingsFields={[
              { name: 'practiceId', label: 'Practice / tenant ID' },
              { name: 'baseUrl', label: 'FHIR base URL', placeholder: 'https://…/fhir/r4' },
              { name: 'matchOn', label: 'Patient matching', type: 'select', noEmpty: true, options: [{ value: 'NAME_DOB_PHONE', label: 'Name + DOB + phone' }, { value: 'NAME_DOB', label: 'Name + DOB' }, { value: 'MRN', label: 'MRN only' }] },
              { name: 'syncDirection', label: 'Sync direction', type: 'select', noEmpty: true, options: [{ value: 'BIDIRECTIONAL', label: 'Two-way' }, { value: 'EHR_TO_CRM', label: 'EHR → CRM only' }, { value: 'CRM_TO_EHR', label: 'CRM → EHR only' }] },
              { name: 'autoCreatePatients', label: 'Create new patients in the EHR when a lead converts', type: 'checkbox' },
              { name: 'syncAppointments', label: 'Push CRM appointments to the EHR schedule', type: 'checkbox' },
              { name: 'importExistingPatients', label: 'Import existing EHR patients for caller lookup', type: 'checkbox' },
            ]}
            capabilities={['Patient search & match', 'Auto-create new patients', 'Appointment sync', 'MRN back-fill', 'Insurance on file']}
            stats={[
              ['Patients queued for EHR', ehr?.pendingPatients ?? 0],
              ['Appointments queued', ehr?.pendingAppointments ?? 0],
              ['Patients linked', ehr?.linkedPatients ?? 0],
            ]}
            onSaved={() => {
              toast('EHR preferences saved')
              reload()
            }}
          />
        </div>
      )}
      {toastNode}
    </div>
  )
}

function IntegrationCard({ integration, canEdit, title, icon, description, providers, settingsFields, capabilities, stats, onSaved }) {
  const [provider, setProvider] = useState('')
  const [settings, setSettings] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setProvider(integration?.provider || '')
    setSettings(integration?.settings || {})
  }, [integration])

  const [tone, label] = STATUS[integration?.status] || STATUS.NOT_CONNECTED

  async function save(status) {
    setSaving(true)
    setError('')
    try {
      await crm.saveIntegration(integration.kind, { provider: provider || null, status: status || null, settings })
      onSaved()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card
      title={<span className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><Icon name={icon} /></span>{title}</span>}
      actions={<Pill tone={tone} dot>{label}</Pill>}
    >
      <p className="m-0 text-[13px] text-mist-700">{description}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {capabilities.map((c) => <Pill key={c} tone="ink">{c}</Pill>)}
      </div>
      {stats && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {stats.map(([l, v]) => (
            <div key={l} className="rounded-lg bg-mist-25 px-3 py-2">
              <p className="m-0 font-mono text-[18px] font-semibold text-navy">{v}</p>
              <p className="m-0 text-[11.5px] text-mist-500">{l}</p>
            </div>
          ))}
        </div>
      )}
      <fieldset disabled={!canEdit} className="m-0 mt-4 border-0 p-0">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field field={{ name: 'provider', label: 'Provider', type: 'select', options: providers, emptyLabel: 'Choose…' }} value={provider} onChange={setProvider} />
          {settingsFields.map((f) => (
            <Field key={f.name} field={f} value={settings[f.name] ?? (f.type === 'checkbox' ? false : '')} onChange={(v) => setSettings((s) => ({ ...s, [f.name]: v }))} />
          ))}
        </div>
      </fieldset>
      {error && <p className="m-0 mt-2 text-[13px] font-semibold text-warn">{error}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-mist-500">{integration?.updatedAt ? `Last updated ${fmtDateTime(integration.updatedAt)}` : 'Not configured yet'}</span>
        {canEdit && (
          <div className="flex gap-2">
            {integration?.status && integration.status !== 'NOT_CONNECTED' && integration.status !== 'DISABLED' && (
              <Button variant="secondary" disabled={saving} onClick={() => save('DISABLED')}>Disable</Button>
            )}
            <Button disabled={saving || !provider} onClick={() => save(null)}>{saving ? 'Saving…' : 'Save & request connection'}</Button>
          </div>
        )}
      </div>
    </Card>
  )
}

/* ─── Insurance checks ─────────────────────────────────────────────────── */
const CHECK_MODES = { LIVE: ['green', 'On'], TEST: ['amber', 'Test mode'], OFF: ['gray', 'Off'] }

function InsuranceChecksCard({ canEdit, toast }) {
  const { data, error, setData } = useAsync(() => crm.insuranceSettings(), [])
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const v = form || { npi: data?.npi || '', taxId: data?.taxId || '', onAccept: Boolean(data?.onAccept), beforeVisit: Boolean(data?.beforeVisit) }
  const set = (name) => (value) => setForm({ ...v, [name]: value })
  const [tone, label] = CHECK_MODES[data?.mode] || CHECK_MODES.OFF

  async function save() {
    setSaving(true)
    setProblem('')
    try {
      setData(await crm.saveInsuranceSettings(v))
      setForm(null)
      toast('Insurance check settings saved')
    } catch (err) {
      setProblem(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card
      className="mb-4"
      title="Insurance checks"
      subtitle="Utessa asks the insurer through Availity if a patient is covered and shows the plan, copay and deductible on the referral and the patient."
      actions={data && <Pill tone={tone} dot>{label}</Pill>}
    >
      {!data ? (error ? <Alert>{error}</Alert> : <Loading />) : (
        <div className="space-y-3">
          {data.mode === 'OFF' && <Alert tone="info">Utessa’s connection to the insurers is not on yet. You can save these settings now.</Alert>}
          {data.mode === 'TEST' && <Alert tone="warn">Test mode: “Check now” shows a made-up answer from Availity’s demo. Nothing about your patients is sent.</Alert>}
          <fieldset disabled={!canEdit} className="m-0 border-0 p-0">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-3">
                <Field field={{ name: 'npi', label: 'Practice NPI', hint: 'The insurer sees this number. 10 digits.' }} value={v.npi} onChange={set('npi')} />
                <Field field={{ name: 'taxId', label: 'Practice tax ID', hint: 'Only some insurers ask for it. 9 digits.' }} value={v.taxId} onChange={set('taxId')} />
              </div>
              <div className="space-y-2">
                <Field field={{ name: 'onAccept', label: 'Check when we accept a referral', type: 'checkbox' }} value={v.onAccept} onChange={set('onAccept')} />
                <Field field={{ name: 'beforeVisit', label: 'Check again 2 days before the visit', type: 'checkbox', hint: 'For incoming referrals with a booked visit.' }} value={v.beforeVisit} onChange={set('beforeVisit')} />
              </div>
            </div>
          </fieldset>
          <Alert>{problem}</Alert>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12.5px] text-mist-600">{data.usedThisMonth} of {data.monthlyLimit} checks used this month</span>
            {canEdit && <Button disabled={saving || !form} onClick={save}>{saving ? 'Saving…' : 'Save'}</Button>}
          </div>
        </div>
      )}
    </Card>
  )
}

/* ─── RingCentral (live connector) ─────────────────────────────────────── */
function RingCentralCard({ canEdit, toast }) {
  const rc = useRingCentralPhone()
  const s = rc.status
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [autoText, setAutoText] = useState(true)
  const [text, setText] = useState('')
  const [savingText, setSavingText] = useState(false)

  useEffect(() => {
    if (!s) return
    setAutoText(Boolean(s.autoTextEnabled))
    setText(s.autoTextMessage || '')
  }, [s])

  async function connect() {
    setBusy(true)
    setMsg('')
    const res = await rc.connect()
    setBusy(false)
    if (res?.ok === false) setMsg(res.message || 'RingCentral sign-in did not finish.')
    else if (res?.ok) toast(res.message || 'RingCentral connected')
  }
  async function disconnect() {
    setBusy(true)
    try {
      await rc.disconnect()
      toast('RingCentral disconnected for your account')
    } catch (err) {
      setMsg(err.message)
    }
    setBusy(false)
  }
  async function syncNow() {
    setBusy(true)
    try {
      const r = await crm.rcSync()
      toast(r.error ? `Synced with warnings: ${r.error}` : `Synced: ${r.newCalls} new calls, ${r.missedCalls} missed, ${r.autoTexts} auto-texts, ${r.newTexts} new texts`)
      rc.reload()
    } catch (err) {
      setMsg(err.message)
    }
    setBusy(false)
  }
  async function saveAutoText() {
    setSavingText(true)
    try {
      await crm.savePhonePractice({ missedCallAutoText: autoText, missedCallTextMessage: text.trim() })
      toast('Missed-call auto-text saved')
      rc.reload()
    } catch (err) {
      setMsg(err.message)
    }
    setSavingText(false)
  }

  const phaseLabel = {
    ready: ['green', 'Browser phone ready'],
    starting: ['amber', 'Starting browser phone…'],
    error: ['red', 'Browser phone error'],
    off: ['gray', 'Browser phone off'],
  }[rc.phase] || ['gray', '']

  return (
    <Card
      className="mb-4"
      title={(
        <span className="flex flex-wrap items-center gap-2">
          <Icon name="phone" /> RingCentral
          {s && <Pill tone={s.connected ? 'green' : s.status === 'ERROR' ? 'red' : 'gray'} dot>{s.connected ? 'Connected' : s.status === 'ERROR' ? 'Reconnect needed' : 'Not connected'}</Pill>}
          {s?.connected && <Pill tone={phaseLabel[0]}>{phaseLabel[1]}</Pill>}
        </span>
      )}
      subtitle="Calls ring in Utessa with the caller’s record, click-to-call from any number, the call log syncs automatically, missed callers get a text back, and texts go out from your RingCentral number."
    >
      {!s ? <Loading /> : (
        <div className="space-y-4">
          <Alert>{msg || (rc.phase === 'error' ? rc.error : '') || (s.status === 'ERROR' ? s.lastError : '')}</Alert>
          {!s.configured && (
            <Alert tone="warn">
              RingCentral isn’t set up on the server yet. Add RINGCENTRAL_ENABLED=true, RINGCENTRAL_CLIENT_ID and RINGCENTRAL_CLIENT_SECRET to the backend .env and restart it.
            </Alert>
          )}
          <div className="flex flex-wrap items-center gap-3">
            {s.connected ? (
              <>
                <div className="min-w-0 flex-1 text-[13.5px] text-navy">
                  <p className="m-0 font-semibold">{s.extensionName || 'Your extension'}{s.extensionNumber ? ` · ext ${s.extensionNumber}` : ''}</p>
                  <p className="m-0 text-mist-600">
                    Caller ID {s.callerIdNumber ? formatPhone(s.callerIdNumber) : 'not set'} · Texts from {s.smsNumber ? formatPhone(s.smsNumber) : 'no SMS-enabled number'}
                    {s.lastSyncAt ? ` · last synced ${fmtDateTime(s.lastSyncAt)}` : ''}
                  </p>
                </div>
                <Button variant="secondary" onClick={syncNow} disabled={busy}><Icon name="refresh" /> Sync now</Button>
                <Button variant="danger" onClick={disconnect} disabled={busy}>Disconnect</Button>
              </>
            ) : (
              <>
                <p className="m-0 min-w-0 flex-1 text-[13.5px] text-mist-700">
                  Each person signs in with their own RingCentral login, so calls to their extension ring in their browser.
                </p>
                <Button onClick={connect} disabled={busy || !s.configured}><Icon name="link" /> {s.status === 'ERROR' ? 'Reconnect RingCentral' : 'Connect RingCentral'}</Button>
              </>
            )}
          </div>

          {s.connectedStaff?.length > 0 && (
            <p className="m-0 text-[12.5px] text-mist-600">Connected staff: {s.connectedStaff.join(', ')}</p>
          )}

          <div className="rounded-[5px] border border-mist-200 p-4">
            <p className="m-0 text-[14px] font-semibold text-navy">Missed-call auto-text</p>
            <p className="m-0 mt-0.5 text-[12.5px] text-mist-600">
              Sent from your RingCentral number when a call is missed. Skipped for numbers that replied STOP, do-not-contact records and patients without SMS consent; never sent twice to the same number within 2 hours.
            </p>
            <label className="mt-3 flex items-center gap-2 text-[13.5px] text-navy">
              <input type="checkbox" checked={autoText} onChange={(e) => setAutoText(e.target.checked)} disabled={!canEdit} />
              Text missed callers automatically
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              disabled={!canEdit || !autoText}
              rows={2}
              maxLength={600}
              aria-label="Auto-text message"
              className="mt-2 w-full rounded-lg border border-mist-300 px-3 py-2 text-[13.5px] text-navy outline-none focus:border-brand-600 disabled:bg-mist-50"
            />
            {canEdit && (
              <div className="mt-2 flex justify-end">
                <Button size="sm" onClick={saveAutoText} disabled={savingText || (autoText && !text.trim())}>{savingText ? 'Saving…' : 'Save auto-text'}</Button>
              </div>
            )}
          </div>

          {canEdit && s.redirectUri && (
            <details className="text-[12.5px] text-mist-700">
              <summary className="cursor-pointer font-semibold text-navy">RingCentral app setup</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                <li>OAuth redirect URI (must match the RingCentral app exactly): <code className="rounded bg-mist-100 px-1">{s.redirectUri}</code></li>
                <li>App permissions: VoIP Calling, Read Call Log, Read Messages, SMS, Read Accounts, Call Control, Read Presence.</li>
                <li>Turn on “Issue refresh tokens” so staff stay signed in.</li>
                <li>Browser calling needs a digital line and an emergency address on each extension.</li>
              </ul>
            </details>
          )}
        </div>
      )}
    </Card>
  )
}
