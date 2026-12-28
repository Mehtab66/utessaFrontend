import { useEffect, useState } from 'react'
import { fmtDate } from '../crm/ui'
import { team } from '../team/teamApi'

/**
 * "Invite to Utessa" in the provider and staff form. Ticked when the person can already sign in or has an
 * open invite; then it can't be changed here, so saving again never sends a second email.
 */
export default function InviteBox({ values, setFields }) {
  const [access, setAccess] = useState(null) // null while loading
  useEffect(() => {
    let alive = true
    team.overview().then((t) => { if (alive) setAccess(t) }).catch(() => { if (alive) setAccess({}) })
    return () => { alive = false }
  }, [])

  const email = String(values.email || '').trim().toLowerCase()
  const isThisPerson = (x) => (x.staffMemberId ? x.staffMemberId === values._recordId : Boolean(email) && x.email?.toLowerCase() === email)
  const member = access?.members?.find(isThisPerson)
  const invite = access?.invites?.find(isThisPerson)
  const expired = Boolean(invite) && new Date(invite.expiresAt) <= new Date()
  const settled = Boolean(member || (invite && !expired))
  const hint = !access ? 'Checking for an invite…'
    : member ? `Can already sign in as ${member.email}.`
      : settled ? `Invite sent to ${invite.email} on ${fmtDate(invite.sentAt)}. Not accepted yet. You can resend or cancel it on the Team page.`
        : expired ? `The invite to ${invite.email} expired on ${fmtDate(invite.expiresAt)}. Tick to send a new one when you save.`
          : 'Emails a login invite to the work email when you save.'

  return (
    <label className="flex items-start gap-2 pt-1 text-[13px] font-semibold text-navy">
      <input type="checkbox" className="mt-0.5" checked={settled || Boolean(values.createLogin)} disabled={!access || settled} onChange={(e) => setFields({ createLogin: e.target.checked })} />
      <span>
        Invite to Utessa
        <span className="block text-[12px] font-normal text-mist-600">{hint}</span>
      </span>
    </label>
  )
}
