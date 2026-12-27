import { useCallback, useState } from 'react'
import BillingCheck from './BillingCheck'
import { REFERRAL_STATUSES, crm, labelOf, providerChoices } from './crmApi'
import { CANCEL_REASONS, DECLINE_REASONS_IN, DECLINE_REASONS_OUT, DOC_FILES, JOIN_TO_SEND, OTHER_WAYS, isOut, officeOf } from './referralShared'
import { AppLink, FormModal, formatPhone, fromLocalInput, toLocalInput } from './ui'

const FAX = { value: 'FAX', label: 'Fax from Utessa' }
const LINK = { value: 'LINK', label: 'Secure link by email' }
const UTESSA = { value: 'UTESSA', label: 'In Utessa (their own account)' }
const byFax = (v) => v.how === 'FAX'
const byLink = (v) => v.how === 'LINK'
const inUtessa = (v) => v.how === 'UTESSA'
/** The email was confirmed before and the office has a working link there. */
const linkWorks = (r, ctx) => ['SENT', 'OPENED'].includes(ctx.link?.state) && ctx.link.email === r.officeEmail?.toLowerCase()

/** Why Utessa can't fax. A free account has no Phone page, so it gets a way that works for it. */
const noFax = (r, ctx) => (!ctx.freeAccount ? 'Utessa can’t send faxes yet. Connect RingCentral on the Phone page.'
  : `Sending faxes from Utessa needs the paid Patient Access plan.${isOut(r) ? ' You can close this, click “See the fax pages” under Documents, print them and fax them yourself.' : ''}${r.status === 'DRAFT' ? ' Then click “Sent another way”.' : ''}`)

/** How to reach the other office: which way, where, and a tick that the address was checked. others: more ways to choose. */
function contact(r, ctx, { others = [], show = () => true } = {}) {
  const shared = ctx.network?.shared
  const direct = shared || ctx.network?.canSend
  const ways = [direct && UTESSA, !shared && !ctx.linkProblem && LINK, FAX, ...others].filter(Boolean)
  // Only the address that was confirmed before needs no new tick
  const known = (v) => linkWorks(r, ctx) && v.email?.trim().toLowerCase() === ctx.link.email
  const how = direct ? 'UTESSA' : linkWorks(r, ctx) || (!ctx.linkProblem && (!ctx.canFax || !r.officeFax)) ? 'LINK' : 'FAX'
  return {
    initial: { how, faxNumber: formatPhone(r.officeFax) || '', email: r.officeEmail || '', faxChecked: false, emailChecked: false },
    fields: [
      { name: 'how', label: 'How?', type: 'select', noEmpty: true, span: 2, options: ways, show },
      !shared && ctx.networkStatus && ctx.networkStatus !== 'VERIFIED' && !ctx.network?.problem && {
        name: 'direct', type: 'info', show,
        text: ctx.networkStatus === 'PENDING' ? 'After Utessa checks your practice by phone, you can also send straight to practices in the Utessa network.'
          : <>{JOIN_TO_SEND} <AppLink to="/app/crm/referrals?network=1" className="font-semibold text-brand-700">Join the Utessa network</AppLink></>,
      },
      ctx.network?.problem && { name: 'join', type: 'info', text: ctx.network.problem, show },
      ctx.network && { name: 'who', type: 'info', text: `${ctx.network.officeLegalName}, NPI ${ctx.network.officeNpi}${ctx.network.officeAddress ? `, ${ctx.network.officeAddress}` : ''}. Utessa checked this practice by phone.`, show: (v) => show(v) && inUtessa(v) },
      direct && !ctx.network.acceptingNew && { name: 'closed', type: 'info', tone: 'warn', text: 'This practice says it is not accepting new referrals now.', show: (v) => show(v) && inUtessa(v) && !shared },
      !ctx.canFax && { name: 'nofax', type: 'info', tone: 'warn', text: noFax(r, ctx), show: (v) => show(v) && byFax(v) },
      { name: 'faxNumber', label: 'Fax number *', type: 'tel', required: true, span: 2, show: (v) => show(v) && byFax(v) },
      { name: 'faxChecked', label: 'I checked that this is the office’s fax number', type: 'checkbox', span: 2, show: (v) => show(v) && byFax(v) },
      { name: 'email', label: 'Office email *', type: 'email', required: true, span: 2, hint: 'The one-time code to open the link goes to this email too. An office that is new to Utessa makes a free account to see the referral.', show: (v) => show(v) && byLink(v) },
      { name: 'emailChecked', label: 'I checked that this is the office’s email', type: 'checkbox', span: 2, show: (v) => show(v) && byLink(v) && !known(v) },
      ctx.linkWarning && { name: 'local', type: 'info', tone: 'warn', text: ctx.linkWarning, show: (v) => show(v) && byLink(v) },
    ],
    /** What the server needs. Throws when the address was not checked. */
    read: ({ faxChecked, emailChecked, ...v }) => {
      if (byFax(v) && !faxChecked) throw new Error('Please confirm the fax number.')
      if (byLink(v) && !emailChecked && !known(v)) throw new Error('Please confirm the email.')
      return { ...v, faxNumber: byFax(v) ? v.faxNumber : null, email: byLink(v) ? v.email : null, numberChecked: byFax(v) || byLink(v) }
    },
  }
}
const note = (placeholder) => ({ name: 'note', label: 'Note', type: 'textarea', rows: 2, placeholder })

/** "Tell the office" box, by secure link or fax. Ticked when we already know how to reach them. */
function tell(r, ctx, { label, hint = 'They see the status only, not your notes.' } = {}) {
  if (ctx.network?.shared) {
    return { initial: {}, fields: [{ name: 'told', type: 'info', text: `${ctx.network.officeName} sees this in Utessa right away. Your notes stay with you.` }], read: (v) => v }
  }
  const possible = !ctx.linkProblem || Boolean(ctx.canFax)
  const c = contact(r, ctx, { show: (v) => Boolean(v.tellOffice) })
  return {
    initial: { ...c.initial, tellOffice: linkWorks(r, ctx) || Boolean(ctx.canFax && r.officeFax) },
    fields: [
      { name: 'tellOffice', label: label || `Tell ${officeOf(r)}`, type: 'checkbox', span: 2, disabled: !possible, hint: possible ? hint : noFax(r, ctx) },
      ...c.fields,
    ],
    read: (v) => (v.tellOffice ? c.read(v) : { ...v, how: null, email: null, faxNumber: null }),
  }
}

const asked = (v) => v.authorizationStatus && v.authorizationStatus !== 'NOT_NEEDED'
const answered = (v) => v.authorizationStatus === 'APPROVED'

/** The insurer's permission, filled in by hand. Used by two forms. */
const authorization = {
  initial: (r) => ({
    authorizationStatus: r.authorizationStatus || '', authorizationNumber: r.authorizationNumber || '',
    requestedOn: r.authorizationRequestedOn || '', startsOn: r.authorizationStartsOn || '', expiresOn: r.authorizationExpiresOn || '',
    visits: r.authorizationVisits || '', visitsUsed: r.authorizationVisitsUsed || 0,
  }),
  fields: [
    { name: 'authorizationStatus', label: 'Authorization *', type: 'select', required: true, emptyLabel: 'Choose…', options: [{ value: 'NOT_NEEDED', label: 'Not needed' }, { value: 'REQUESTED', label: 'Needed, requested' }, { value: 'APPROVED', label: 'Approved' }, { value: 'DENIED', label: 'Denied' }] },
    { name: 'authorizationNumber', label: 'Authorization number', show: asked },
    { name: 'requestedOn', label: 'Requested on', type: 'date', show: asked },
    { name: 'startsOn', label: 'Valid from', type: 'date', show: answered },
    { name: 'expiresOn', label: 'Valid until', type: 'date', show: answered },
    { name: 'visits', label: 'Visits approved', type: 'number', min: 1, max: 999, show: answered, hint: 'Leave empty if there is no limit.' },
    { name: 'visitsUsed', label: 'Visits already used', type: 'number', min: 0, max: 999, show: (v) => answered(v) && v.visits, hint: 'Utessa adds 1 when the patient is marked as seen.' },
  ],
  read: (v) => ({
    authorizationStatus: v.authorizationStatus,
    authorizationNumber: asked(v) ? v.authorizationNumber : '',
    authorization: {
      requestedOn: (asked(v) && v.requestedOn) || null, startsOn: (answered(v) && v.startsOn) || null, expiresOn: (answered(v) && v.expiresOn) || null,
      visits: answered(v) && v.visits ? Number(v.visits) : null, visitsUsed: answered(v) && v.visits ? Number(v.visitsUsed || 0) : null,
    },
  }),
}

/** The form for each step: what it asks and what it sends. ctx: { canFax, freeAccount, link, linkProblem, linkWarning, missing, partners, network, networkStatus, sendProblem }. */
const STEPS = {
  send: (r, ctx) => {
    if (ctx.network?.shared) {
      return {
        title: 'Answer the office',
        submitLabel: 'Send answer',
        initial: { note: '' },
        fields: [
          { name: 'asked', type: 'info', text: `They need: ${r.needsInfo}. Documents you added are already there.` },
          note('Optional message'),
        ],
        run: (v) => crm.referralStep(r.id, 'send-utessa', v),
        done: 'Answer sent',
      }
    }
    const c = contact(r, ctx)
    return {
      title: r.status === 'DRAFT' ? 'Send referral' : 'Send again',
      submitLabel: 'Send',
      initial: { ...c.initial, faxNote: '', linkNote: '' },
      fields: [
        ctx.missing?.length > 0 && { name: 'missing', type: 'info', tone: 'warn', text: `Missing: ${ctx.missing.join(', ')}. You can still send, but the office may ask for it.` },
        ...c.fields,
        ctx.sendProblem && ctx.sendProblem !== ctx.network?.problem && { name: 'limit', type: 'info', tone: 'warn', text: ctx.sendProblem },
        { name: 'what', type: 'info', text: (v) => (inUtessa(v)
          ? 'The referral and your documents go straight into their Utessa account. You see here when they open it, accept it, book the visit and send the report.'
          : byLink(v)
          ? 'They get an email without patient details. The link opens the referral and your documents, and they can accept, decline, send the visit date and the report there. A new office makes a free account first.'
          : 'They will receive a cover page, the referral form, a reply form with tick boxes, and the documents you added.') },
        { ...note('Optional'), name: 'faxNote', label: 'Message on the cover page', hint: 'Don’t write the patient’s name or health details here.', show: byFax },
        { ...note('Optional'), name: 'linkNote', label: 'Message to the office', hint: 'They read it with the referral.', show: (v) => byLink(v) || inUtessa(v) },
        r.priority === 'URGENT' && { name: 'urgent', type: 'info', tone: 'warn', text: 'Urgent: also call the office today to confirm they have it. Utessa creates this task for you.' },
      ],
      run: (all) => {
        const { faxNote, linkNote, ...v } = c.read(all)
        if (inUtessa(v)) return crm.referralStep(r.id, 'send-utessa', { note: linkNote })
        return byLink(v) ? crm.referralStep(r.id, 'send-link', { ...v, note: linkNote }) : crm.referralStep(r.id, 'send', { ...v, note: faxNote })
      },
      done: (v, result) => (inUtessa(v) || result?.sentHow === 'UTESSA' ? 'Referral sent. It is in their Utessa list now.' : byLink(v) ? 'Email sent to the office' : 'Sending the fax'),
    }
  },
  'sent-another-way': (r) => ({
    title: 'Sent another way',
    initial: { how: 'PORTAL', note: '' },
    fields: [
      { name: 'how', label: 'How was it sent?', type: 'select', noEmpty: true, options: OTHER_WAYS, span: 2 },
      note('Who you spoke to, or a confirmation number'),
    ],
    run: (v) => crm.referralStep(r.id, 'sent-another-way', v),
    done: 'Marked as sent',
  }),
  answer: (r) => ({
    title: 'Update status',
    initial: {
      status: { ACCEPTED: 'SCHEDULED', SCHEDULED: 'SEEN', NO_SHOW: 'SCHEDULED', UNREACHABLE: 'SCHEDULED' }[r.status] || 'ACCEPTED',
      source: 'STAFF_CALL', appointmentAt: toLocalInput(r.appointmentAt), reason: DECLINE_REASONS_OUT[0], info: '', note: '',
    },
    fields: [
      { name: 'status', label: 'New status', type: 'select', noEmpty: true, options: ['ACCEPTED', 'SCHEDULED', 'SEEN', 'NEEDS_INFO', 'DECLINED', 'NO_SHOW', 'UNREACHABLE'].map((s) => ({ value: s, label: labelOf(REFERRAL_STATUSES, s) })) },
      { name: 'source', label: 'How do you know?', type: 'select', noEmpty: true, options: [{ value: 'STAFF_CALL', label: 'We called the office' }, { value: 'RETURNED_FAX', label: 'From a returned fax' }, { value: 'PATIENT', label: 'The patient told us' }] },
      { name: 'appointmentAt', label: 'Appointment date and time *', type: 'datetime', required: true, span: 2, show: (v) => v.status === 'SCHEDULED' },
      { name: 'info', label: 'What do they need? *', required: true, span: 2, show: (v) => v.status === 'NEEDS_INFO' },
      { name: 'reason', label: 'Reason', type: 'select', noEmpty: true, options: DECLINE_REASONS_OUT, span: 2, show: (v) => v.status === 'DECLINED' },
      note('Who you spoke to'),
    ],
    run: (v) => crm.referralStep(r.id, 'answer', { ...v, appointmentAt: v.status === 'SCHEDULED' ? fromLocalInput(v.appointmentAt) : null }),
    done: 'Status updated',
  }),
  'ask-report': (r, ctx) => {
    if (ctx.network?.shared) {
      return {
        title: 'Ask for the report',
        submitLabel: 'Ask',
        initial: {},
        fields: [{ name: 'what', type: 'info', text: `${ctx.network.officeName} gets a task in Utessa to send you the report.` }],
        run: () => crm.referralStep(r.id, 'ask-report'),
        done: 'Request sent',
      }
    }
    const c = contact(r, ctx)
    return {
      title: 'Ask for the report',
      submitLabel: 'Send',
      initial: c.initial,
      fields: [
        ...c.fields,
        { name: 'what', type: 'info', text: (v) => (byLink(v) ? 'They can upload the visit note or report with the link.' : 'Utessa sends a one-page letter asking for the visit note or report.') },
      ],
      run: (v) => crm.referralStep(r.id, 'ask-report', c.read(v)),
      done: 'Request sent',
    }
  },
  report: (r) => ({
    title: 'Attach report',
    initial: { file: null, reviewerId: '' },
    fields: [
      { name: 'file', label: 'Report file *', type: 'file', accept: DOC_FILES, required: true, span: 2 },
      { name: 'reviewerId', label: 'Who should review it?', type: 'member', emptyLabel: 'The owner of the referral', span: 2 },
    ],
    run: (v) => crm.attachReferralReport(r.id, v),
    done: 'Report attached',
  }),
  resend: (r, ctx) => {
    const others = (ctx.partners || []).filter((p) => p.id !== r.referralPartnerId)
    const same = others.filter((p) => p.specialty && r.specialty && p.specialty.toLowerCase() === r.specialty.toLowerCase())
    const list = [...same, ...others.filter((p) => !same.includes(p))]
    return {
      title: 'Send to another specialist',
      submitLabel: 'Create copy',
      initial: { partnerId: list[0]?.id || '' },
      fields: [
        { name: 'partnerId', label: 'Office *', type: 'select', noEmpty: true, required: true, span: 2, options: list.map((p) => ({ value: p.id, label: p.specialty ? `${p.name} · ${p.specialty}` : p.name })) },
        { name: 'what', type: 'info', text: list.length ? 'Reason, diagnosis and documents are copied to a new draft. This referral stays in the history.' : 'There is no other office in your partner list. Add one first.' },
      ],
      run: (v) => crm.resendReferral(r.id, v.partnerId),
      done: 'Copy created. Check it and send.',
    }
  },
  cancel: (r) => ({
    title: 'Cancel referral',
    submitLabel: 'Cancel referral',
    initial: { reason: CANCEL_REASONS[0], note: '' },
    fields: [
      { name: 'reason', label: 'Reason', type: 'select', noEmpty: true, options: CANCEL_REASONS, span: 2 },
      note(''),
      { name: 'what', type: 'info', text: 'The referral and its history are kept. Nothing is deleted.' },
    ],
    run: (v) => crm.referralStep(r.id, 'cancel', v),
    done: 'Referral cancelled',
  }),
  accept: (r, ctx) => {
    const t = tell(r, ctx)
    return {
      title: 'Accept referral',
      submitLabel: 'Accept',
      initial: t.initial,
      fields: t.fields,
      run: (v) => crm.referralStep(r.id, 'accept', t.read(v)),
      done: 'Referral accepted',
    }
  },
  decline: (r, ctx) => {
    const t = tell(r, ctx)
    return {
      title: 'Decline referral',
      submitLabel: 'Decline',
      initial: { ...t.initial, reason: DECLINE_REASONS_IN[0] },
      fields: [{ name: 'reason', label: 'Reason', type: 'select', noEmpty: true, options: DECLINE_REASONS_IN, span: 2 }, ...t.fields],
      run: (v) => crm.referralStep(r.id, 'decline', t.read(v)),
      done: 'Referral declined',
    }
  },
  'ask-info': (r, ctx) => {
    const t = tell(r, ctx, { label: `Send this to ${officeOf(r)}`, hint: 'They get exactly the text above.' })
    return {
      title: 'Ask for information',
      initial: { ...t.initial, info: '' },
      fields: [{ name: 'info', label: 'What do you need? *', type: 'textarea', required: true, placeholder: 'Last lab results' }, ...t.fields],
      run: (v) => crm.referralStep(r.id, 'ask-info', t.read(v)),
      done: 'Saved. Waiting for the other office.',
    }
  },
  insurance: (r) => ({
    title: 'Record insurance check',
    subtitle: [r.insurancePayer || 'No insurance entered', r.memberId && `member ID ${r.memberId}`].filter(Boolean).join(', '),
    initial: { insuranceStatus: r.insuranceStatus || '', ...authorization.initial(r), note: '' },
    fields: [
      { name: 'insuranceStatus', label: 'Coverage *', type: 'select', required: true, emptyLabel: 'Choose…', options: [{ value: 'ACTIVE', label: 'Active' }, { value: 'INACTIVE', label: 'Not active' }, { value: 'UNCONFIRMED', label: 'Could not confirm' }] },
      ...authorization.fields,
      note(''),
    ],
    run: (v) => crm.referralStep(r.id, 'insurance', { insuranceStatus: v.insuranceStatus, note: v.note, ...authorization.read(v) }),
    done: 'Insurance check saved',
  }),
  authorization: (r) => ({
    title: 'Authorization',
    initial: { ...authorization.initial(r), note: '' },
    fields: [...authorization.fields, note('')],
    run: (v) => crm.referralStep(r.id, 'authorization', { note: v.note, ...authorization.read(v) }),
    done: 'Authorization saved',
  }),
  schedule: (r, ctx) => {
    const t = tell(r, ctx)
    return {
      title: 'Schedule visit',
      initial: { ...t.initial, appointmentAt: toLocalInput(r.appointmentAt), providerName: r.appointmentProvider || r.referredToProvider || '' },
      fields: [
        { name: 'appointmentAt', label: 'Date and time *', type: 'datetime', required: true },
        ctx.freeAccount ? { name: 'providerName', label: 'Provider' } : { name: 'providerName', label: 'Provider', type: 'suggest', load: providerChoices },
        ...(ctx.freeAccount ? [] : [{
          name: 'billing', type: 'panel',
          render: ({ values: v, setFields }) => (
            <BillingCheck visit={{ patientId: r.patientId, referralId: r.id, providerName: v.providerName || null, visitOn: v.appointmentAt?.slice(0, 10) || null }} onPick={(name) => setFields({ providerName: name })} />
          ),
        }]),
        ...(ctx.freeAccount ? [{ name: 'paidNote', type: 'info', text: 'This saves the date on the referral. With the paid plan, the visit also goes on your Utessa calendar in Appointments.' }] : []),
        ...t.fields,
      ],
      run: (v) => crm.referralStep(r.id, 'schedule', { ...t.read(v), appointmentAt: fromLocalInput(v.appointmentAt) }),
      done: 'Visit scheduled',
    }
  },
  'send-report': (r, ctx) => {
    const c = contact(r, ctx, { others: OTHER_WAYS })
    return {
      title: 'Send report back',
      submitLabel: 'Send report',
      initial: { ...c.initial, file: null },
      fields: [
        { name: 'file', label: 'Report file', type: 'file', accept: DOC_FILES, span: 2, hint: ctx.hasReport ? 'Leave empty to send the report that is already attached.' : null },
        ...c.fields,
        { name: 'what', type: 'info', text: (v) => (inUtessa(v) ? 'The report goes straight into their referral, and yours closes now.' : byFax(v) ? 'The referral closes when the fax is delivered.' : byLink(v) ? 'The referral closes when they open the report.' : 'The referral closes now.') },
      ],
      run: (v) => crm.sendReferralReport(r.id, c.read(v)),
      done: (v) => (byLink(v) ? 'Email sent to the office' : byFax(v) ? 'Sending the fax' : 'Referral closed'),
    }
  },
  owner: (rows) => ({
    title: 'Change owner',
    subtitle: rows.length === 1 ? rows[0].patientName : `${rows.length} referrals`,
    initial: { userId: rows.length === 1 ? rows[0].assignedUserId || '' : '' },
    fields: [{ name: 'userId', label: 'New owner', type: 'member', emptyLabel: 'Nobody', span: 2 }],
    run: (v) => crm.referralOwner(rows.map((x) => x.id), v.userId),
    done: 'Owner changed',
  }),
  /** ctx.privateSteps: the practice's own steps. */
  private: (rows, ctx) => ({
    title: 'Private step',
    subtitle: rows.length === 1 ? rows[0].patientName : `${rows.length} referrals`,
    initial: { stepId: rows.length === 1 ? rows[0].privateStepId || '' : '' },
    fields: [{ name: 'stepId', label: 'Step', type: 'select', emptyLabel: 'None', span: 2, options: ctx.privateSteps.map((s) => ({ value: s.id, label: s.name })), hint: 'Only your team sees it. The other office sees the normal status.' }],
    run: (v) => crm.setReferralPrivateStep(rows.map((x) => x.id), v.stepId),
    done: 'Private step saved',
  }),
}

/** One place to open any referral step. open(step, referral, ctx); run(step, referral, message) for steps without a form. */
export function useReferralSteps({ toast, onDone }) {
  const [state, setState] = useState(null)
  const [busy, setBusy] = useState(false)
  const close = useCallback(() => setState(null), [])
  const open = (step, r, ctx = {}) => setState({ step, r, ctx })

  async function run(step, r, message) {
    if (busy) return
    setBusy(true)
    try {
      const result = await crm.referralStep(r.id, step)
      toast(message)
      await onDone(step, result)
    } catch (err) {
      toast(err.message, 'error')
      await onDone(step, null)
    } finally {
      setBusy(false)
    }
  }

  const def = state ? STEPS[state.step](state.r, state.ctx) : null
  const node = (
    <FormModal
      open={Boolean(def)}
      title={def?.title}
      subtitle={def?.subtitle ?? (state && !Array.isArray(state.r) ? `${state.r.patientName} ${isOut(state.r) ? 'to' : 'from'} ${officeOf(state.r)}` : null)}
      sections={def ? [{ fields: def.fields.filter(Boolean) }] : []}
      initial={def?.initial}
      submitLabel={def?.submitLabel || 'Save'}
      size="md"
      onClose={close}
      onSubmit={async (v) => {
        const result = await def.run(v)
        setState(null)
        toast(typeof def.done === 'function' ? def.done(v, result) : def.done)
        await onDone(state.step, result)
      }}
    />
  )
  return { open, run, busy, node }
}
