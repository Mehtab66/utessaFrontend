import { useEffect, useState } from 'react'
import { Alert, DataTable, FormModal, Pill, fmtDate } from '../crm/ui'
import { ops } from './opsApi'
import { searchHit } from './opsShared'

const NOT_OURS = 'NONE'

/**
 * Insurance names that people typed on patient records and that are not clearly one of our payers. A person says once
 * what a name means; then the billing check at booking understands it for every patient.
 */
export default function PayerNames({ payers, q, showToast }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [matching, setMatching] = useState(null)

  useEffect(() => {
    ops.payerNames().then(setData).catch((e) => setError(e.message))
  }, [])

  async function decide(body, message) {
    setError('')
    try {
      setData(await ops.matchPayerName(body))
      showToast(message)
    } catch (e) {
      setError(e.message)
    }
  }

  const rows = [
    ...(data?.open || []).map((n) => ({ ...n, id: `open-${n.name}`, open: true })),
    ...(data?.decided || []).map((n) => ({ ...n, id: `done-${n.name}` })),
  ].filter((n) => searchHit(q, [n.name, n.suggestedName, n.payerName, n.decidedBy]))

  const columns = [
    { key: 'name', label: 'Insurance name', render: (n) => <b className="font-semibold">{n.name}</b> },
    { key: 'patients', label: 'Patients' },
    {
      key: 'means', label: 'Your payer',
      render: (n) => (n.open
        ? <Pill tone="amber" dot>{n.suggestedName ? `Is this ${n.suggestedName}?` : 'Choose a payer'}</Pill>
        : n.payerId ? <Pill tone="green" dot>{n.payerName}</Pill> : <Pill tone="gray" dot>Not on our payer list</Pill>),
    },
    { key: 'decidedBy', label: 'Decided by', render: (n) => (n.open ? '—' : [n.decidedBy, fmtDate(n.decidedAt)].filter(Boolean).join(', ')) },
  ]
  const actions = (sel) => (sel.length !== 1 ? [] : [
    sel[0].open && sel[0].suggestedId && {
      label: `Yes, it is ${sel[0].suggestedName}`, tone: 'primary',
      onClick: () => decide({ name: sel[0].name, payerId: sel[0].suggestedId }, `${sel[0].name} is ${sel[0].suggestedName}`),
    },
    { label: sel[0].open ? 'Choose payer' : 'Change', tone: sel[0].open && sel[0].suggestedId ? undefined : 'primary', onClick: () => setMatching(sel[0]) },
    !sel[0].open && { label: 'Undo', onClick: () => decide({ name: sel[0].name, undo: true }, 'Undone') },
  ])

  return (
    <>
      <Alert>{error}</Alert>
      <p className="m-0 mb-3 text-[13px] text-mist-700">
        Utessa warns at booking when a provider is not approved with the patient’s insurance. For that, it must know which payer each insurance name means. Match a name once, and it counts for every patient.
      </p>
      <DataTable
        columns={columns} rows={rows} actions={actions} loading={!data && !error}
        empty={data && (data.open.length || data.decided.length) ? 'No names match this search.' : 'Nothing to match. Every insurance name on your patient records is clear.'}
      />
      <FormModal
        open={Boolean(matching)}
        size="md"
        title={matching ? `Which payer is “${matching.name}”?` : ''}
        subtitle="Medicare Advantage, Medicaid and marketplace plans need their own approval. Don’t match them to the company’s normal plans."
        initial={{ payerId: matching?.open ? matching?.suggestedId || '' : matching?.payerId || NOT_OURS }}
        sections={[{
          fields: [{
            name: 'payerId', label: 'Your payer *', type: 'select', required: true, span: 2, emptyLabel: 'Choose…',
            options: [...payers.filter((p) => p.active).map((p) => ({ value: p.id, label: p.payerType ? `${p.name} (${p.payerType})` : p.name })), { value: NOT_OURS, label: 'Not on our payer list' }],
          }],
        }]}
        onClose={() => setMatching(null)}
        onSubmit={async (v) => {
          setData(await ops.matchPayerName({ name: matching.name, payerId: v.payerId === NOT_OURS ? null : v.payerId }))
          setMatching(null)
          showToast('Name matched')
        }}
      />
    </>
  )
}
