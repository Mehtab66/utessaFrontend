import { useEffect, useState } from 'react'
import { crm } from './crmApi'
import { Alert, Button, Card, ConfirmModal, DetailGrid, Field, Pill, fmtDate, fmtDateTime } from './ui'

const STATES = {
  SENT: ['blue', 'Not opened yet'],
  OPENED: ['teal', 'Opened'],
  EXPIRED: ['amber', 'Expired'],
  LOCKED: ['red', 'Locked'],
  CANCELLED: ['gray', 'Cancelled'],
}

/** The other office's secure link: whether it works, who opened it, and how to send it again or stop it. */
export function SecureLink({ d, toast, onChanged }) {
  const { link, referral: r } = d
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [tone, label] = STATES[link.state] || ['gray', link.state]
  const works = ['SENT', 'OPENED'].includes(link.state)

  async function emailAgain() {
    setBusy(true)
    try {
      await crm.referralStep(r.id, 'email-link')
      toast(`Email sent to ${link.email}`)
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setBusy(false)
      onChanged()
    }
  }

  return (
    <Card title="Secure link" actions={<Pill tone={tone}>{label}</Pill>}>
      {link.emailError && <Alert tone="warn">{link.emailError}</Alert>}
      {works && d.linkWarning && <Alert tone="warn">{d.linkWarning}</Alert>}
      {link.state === 'LOCKED' && <p className="m-0 mb-3 text-[13.5px] text-navy">A wrong code was entered too many times. Call the office, then send a new link.</p>}
      <DetailGrid items={[
        ['Sent to', link.email],
        ['Last opened', link.lastOpenedAt ? `${fmtDateTime(link.lastOpenedAt)}${link.lastOpenedBy ? ` by ${link.lastOpenedBy}` : ''}` : 'Not yet'],
        works && ['Works until', fmtDate(link.expiresAt)],
      ]} />
      {r.open && link.state !== 'CANCELLED' && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={emailAgain}>{busy ? 'Sending…' : works ? 'Email it again' : 'Send a new link'}</Button>
          {works && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCancelling(true)}>Cancel link</Button>}
        </div>
      )}
      <ConfirmModal
        open={cancelling}
        title="Cancel this link?"
        message="The office can’t open the referral with it any more. The referral itself stays as it is."
        confirmLabel="Cancel link"
        onClose={() => setCancelling(false)}
        onConfirm={async () => {
          await crm.referralStep(r.id, 'cancel-link')
          setCancelling(false)
          toast('Link cancelled')
          await onChanged()
        }}
      />
    </Card>
  )
}

/** Messages with the other office. Only these are shared; internal notes are not. */
export function Messages({ d, setData }) {
  const { referral: r, messages, link } = d
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const net = d.network?.shared ? d.network : null
  const canWrite = net ? net.canMessage : r.open && ['SENT', 'OPENED'].includes(link?.state)
  const unread = messages.filter((m) => m.fromOffice && !m.readAt).length

  // Opening the page is reading them; the "New" mark stays until the next refresh
  useEffect(() => {
    if (unread) crm.referralMessagesRead(r.id).catch(() => {})
  }, [unread, r.id])

  async function send(e) {
    e.preventDefault()
    if (busy || !text.trim()) return
    setBusy(true)
    setError('')
    try {
      setData(await crm.referralMessage(r.id, text.trim()))
      setText('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card title="Messages with the office">
      {messages.length === 0 && <p className="m-0 text-[13.5px] text-mist-600">No messages yet.</p>}
      <ul className="m-0 max-h-[420px] list-none space-y-2.5 overflow-y-auto p-0">
        {messages.map((m) => (
          <li key={m.id} className={`rounded-[5px] border px-3 py-2.5 ${m.fromOffice ? 'border-mist-200 bg-white' : 'border-brand-100 bg-brand-50'}`}>
            <p className="m-0 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-mist-600">
              <span>{m.author}, {fmtDateTime(m.createdAt)}</span>
              {m.fromOffice ? !m.readAt && <Pill tone="blue">New</Pill> : <span>{m.readAt ? 'Read' : 'Not read yet'}</span>}
            </p>
            <p className="m-0 mt-0.5 whitespace-pre-line break-words text-[13.5px] text-navy">{m.body}</p>
          </li>
        ))}
      </ul>
      {canWrite ? (
        <form onSubmit={send} className="mt-3">
          <Alert>{error}</Alert>
          <Field field={{ name: 'text', label: 'Write to the office', type: 'textarea', rows: 2, hint: net ? 'They read it in Utessa.' : 'They get an email that there is a message. The text is only on the secure page.' }} value={text} onChange={setText} />
          <div className="mt-2 flex justify-end"><Button type="submit" size="sm" disabled={busy || !text.trim()}>{busy ? 'Sending…' : 'Send message'}</Button></div>
        </form>
      ) : r.open && !net && <p className="m-0 mt-3 text-[12.5px] text-mist-600">To write to the office, send them a working link first.</p>}
    </Card>
  )
}
