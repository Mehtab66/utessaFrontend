import { useState } from 'react'
import { api } from '../../shared/api/client'
import { Button, FormModal, PromptModal, formatPhone, useAsync, useToast } from '../crm/ui'
import { EmptyNote, PageHeader, Panel, StatusPill } from './ui'

const BASE = '/api/v1/platform/practice-checks'
const STATUS = { PENDING: ['warn', 'To call'], VERIFIED: ['ok', 'Verified'], REJECTED: ['bad', 'Refused'] }
const day = (v) => (v ? new Date(v).toLocaleDateString() : '—')

/** Before practices can exchange referrals, Utessa calls the phone number in the public NPI registry and asks for a code. */
export default function PracticeChecksPage() {
  const [toastNode, toast] = useToast()
  const { data, loading, error, reload } = useAsync(() => api(BASE), [])
  const [calling, setCalling] = useState(null)
  const [refusing, setRefusing] = useState(null)
  const waiting = (data || []).filter((c) => c.status === 'PENDING')
  const done = (data || []).filter((c) => c.status !== 'PENDING')

  const row = (c) => {
    const [tone, label] = STATUS[c.status] || ['mute', c.status]
    return (
      <li key={c.organizationId} className="flex flex-wrap items-start justify-between gap-3 border-b border-mist-100 py-4 text-sm text-brand-950 first:pt-0 last:border-0 last:pb-0">
        <div className="min-w-0 flex-1 basis-[300px]">
          <p className="m-0 font-semibold">{c.legalName} <StatusPill tone={tone}>{label}</StatusPill></p>
          <p className="m-0 mt-0.5 text-mist-700">NPI {c.npi}, {c.registryAddress || 'no address'}</p>
          <p className="m-0 mt-0.5 text-mist-700">Account: {c.organizationName}{c.displayName !== c.organizationName ? `, shown as ${c.displayName}` : ''}</p>
          <p className="m-0 mt-0.5 text-mist-700">Asked by {c.requestedBy || 'unknown'}, {day(c.requestedAt)}{c.verifiedAt ? `. Verified ${day(c.verifiedAt)}` : ''}</p>
          {c.rejectReason && <p className="m-0 mt-0.5 text-danger-700">{c.rejectReason}</p>}
          {c.status === 'PENDING' && c.wrongCodes > 0 && <p className="m-0 mt-0.5 text-danger-700">Wrong codes: {c.wrongCodes} of 5</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[15px] font-semibold">{formatPhone(c.registryPhone)}</span>
          {c.status === 'PENDING' && <Button size="sm" onClick={() => setCalling(c)}>Enter code</Button>}
          {c.status !== 'REJECTED' && <Button size="sm" variant="danger" onClick={() => setRefusing(c)}>{c.status === 'VERIFIED' ? 'Remove' : 'Refuse'}</Button>}
        </div>
      </li>
    )
  }

  return (
    <div>
      <PageHeader title="Practice checks" subtitle="Call the number from the public NPI registry, never a number the practice gives you. Ask for the owner or manager and for the 6-digit code they see in Utessa." />
      {error && <p className="mb-4 rounded-[5px] border border-danger-200 bg-danger-50 px-3.5 py-3 text-sm font-semibold text-danger-700">{error}</p>}
      <div className="space-y-4">
        <Panel title="Waiting for a call" right={loading ? null : String(waiting.length)}>
          {waiting.length ? <ul className="m-0 list-none p-0">{waiting.map(row)}</ul> : <EmptyNote>{loading ? 'Loading…' : 'Nothing to check.'}</EmptyNote>}
        </Panel>
        {done.length > 0 && <Panel title="Checked practices"><ul className="m-0 list-none p-0">{done.map(row)}</ul></Panel>}
      </div>
      <FormModal
        open={Boolean(calling)}
        title="Enter the code from the call"
        subtitle={calling && `${calling.legalName}, ${formatPhone(calling.registryPhone)}`}
        size="sm"
        submitLabel="Approve practice"
        initial={{ code: '' }}
        sections={[{ fields: [{ name: 'code', label: 'Code *', required: true, span: 2, placeholder: '123456' }] }]}
        onClose={() => { setCalling(null); reload() }}
        onSubmit={async (v) => {
          await api(`${BASE}/${calling.organizationId}/approve`, { method: 'POST', body: { code: v.code.trim() } })
          setCalling(null)
          toast('Practice approved')
          reload()
        }}
      />
      <PromptModal
        open={Boolean(refusing)}
        title={refusing?.status === 'VERIFIED' ? `Remove ${refusing?.legalName} from the network?` : `Refuse ${refusing?.legalName}?`}
        label="Reason (the practice sees it)"
        required
        confirmLabel={refusing?.status === 'VERIFIED' ? 'Remove' : 'Refuse'}
        onClose={() => setRefusing(null)}
        onConfirm={async (reason) => {
          await api(`${BASE}/${refusing.organizationId}/reject`, { method: 'POST', body: { reason } })
          setRefusing(null)
          toast('Saved')
          reload()
        }}
      />
      {toastNode}
    </div>
  )
}
