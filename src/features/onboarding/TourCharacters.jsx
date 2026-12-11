import { useId } from 'react'

/*
 * The tour's cast: eight practice team members drawn in a realistic illustrated style (original
 * drawings, not photos) — real face proportions, soft shading, eye and hair highlights.
 * Each tour page shows the three people who use that page most (castFor), so the picture changes
 * with the text: Calls shows the front desk and a patient, Payroll shows billing and HR, and so on.
 */

export const PEOPLE = {
  frontdesk: {
    role: 'Front desk', bg: '#A6E9ED', skin: '#F1C9AE', shade: '#D29B80', light: '#FADDCB', hair: '#8A3B1E', hairLight: '#C2643A',
    iris: '#3E6B4A', lips: '#C0505A', style: 'wavy', cloth: ['#C9CDF2', '#8A91DC'], neck: 'crew', headset: true,
  },
  doctor: {
    role: 'Providers', bg: '#C9CDF2', skin: '#B9774F', shade: '#8E5434', light: '#D3936A', hair: '#1E1412', hairLight: '#4A3128',
    iris: '#3B2418', lips: '#8E3B32', style: 'bun', cloth: ['#FFFFFF', '#D9DCE8'], neck: 'coat', earrings: '#F4B81B',
  },
  manager: {
    role: 'Office manager', bg: '#FFE58C', skin: '#EDC2A2', shade: '#C9937A', light: '#F8D9C2', hair: '#A9AEBB', hairLight: '#E2E4EA',
    iris: '#4A6278', lips: '#B5705E', style: 'short', cloth: ['#2BA6AC', '#187279'], neck: 'collar', glasses: true, beard: true,
  },
  nurse: {
    role: 'Clinical staff', bg: '#D3F3E3', skin: '#C68863', shade: '#9C6242', light: '#DCA27C', hair: '#1E1412', hairLight: '#3A2A22',
    iris: '#3B2418', lips: '#9A5446', style: 'cap', cap: '#2BA6AC', cloth: ['#5FB3D6', '#2F7FA6'], neck: 'vneck',
  },
  billing: {
    role: 'Billing', bg: '#FDE2DF', skin: '#F4D2BC', shade: '#D9A58A', light: '#FCE4D6', hair: '#3A2418', hairLight: '#6E4A35',
    iris: '#5A4632', lips: '#B2475A', style: 'bob', cloth: ['#3A3F7A', '#22265A'], neck: 'lapels', glasses: true,
  },
  marketer: {
    role: 'Marketing', bg: '#FFF2C6', skin: '#8D5A3B', shade: '#6A3F27', light: '#A8714F', hair: '#141010', hairLight: '#3A2E2A',
    iris: '#2A1A12', lips: '#6E3428', style: 'curly', cloth: ['#F4B81B', '#D69508'], neck: 'crew', stubble: true,
  },
  hr: {
    role: 'HR / staff admin', bg: '#EAECFC', skin: '#DDA67F', shade: '#B67C58', light: '#EBBE9C', hair: '#B5476A', hairLight: '#D46E8E',
    iris: '#3B2418', lips: '#A4434F', style: 'hijab', cloth: ['#575DAE', '#3A3F7A'], neck: 'crew',
  },
  patient: {
    role: 'Patients', bg: '#F9C4BE', skin: '#F2CDB5', shade: '#D4A189', light: '#FBE2D3', hair: '#C9CCD6', hairLight: '#F4F5FA',
    iris: '#4A6278', lips: '#B0606A', style: 'bun', cloth: ['#E5847A', '#C4605A'], neck: 'cardigan', earrings: '#FFFFFF',
  },
}

/* The three people shown for each page (first one leads), by page id. */
const CAST = {
  'crm-dashboard': ['manager', 'frontdesk', 'marketer'], 'crm-call-desk': ['frontdesk', 'patient', 'nurse'],
  'crm-phone': ['frontdesk', 'patient', 'manager'], 'crm-leads': ['frontdesk', 'marketer', 'patient'],
  'crm-patients': ['doctor', 'patient', 'nurse'], 'crm-recalls': ['nurse', 'patient', 'frontdesk'],
  'crm-referrals': ['doctor', 'frontdesk', 'marketer'], 'crm-opportunities': ['manager', 'doctor', 'billing'],
  'crm-appointments': ['frontdesk', 'patient', 'doctor'], 'crm-tasks': ['nurse', 'frontdesk', 'manager'],
  'crm-call-analytics': ['manager', 'frontdesk', 'billing'], 'crm-targets': ['manager', 'marketer', 'frontdesk'],
  'crm-integrations': ['manager', 'frontdesk', 'billing'],
  creds: ['doctor', 'hr', 'manager'], 'creds-compliance': ['manager', 'doctor', 'hr'], 'creds-payers': ['billing', 'doctor', 'manager'],
  'creds-privileges': ['doctor', 'hr', 'nurse'], 'creds-trackers': ['doctor', 'hr', 'nurse'], staff: ['hr', 'nurse', 'frontdesk'],
  'staff-onboarding': ['hr', 'frontdesk', 'nurse'], 'staff-import': ['hr', 'manager', 'billing'], vendors: ['manager', 'billing', 'hr'],
  'vendor-invoices': ['billing', 'manager', 'hr'], 'vendor-specialties': ['manager', 'doctor', 'billing'], docvault: ['manager', 'hr', 'billing'],
  resources: ['hr', 'nurse', 'frontdesk'], training: ['hr', 'nurse', 'frontdesk'], inventory: ['nurse', 'manager', 'billing'],
  'mkt-overview': ['marketer', 'manager', 'patient'], email: ['marketer', 'patient', 'frontdesk'], 'mkt-automations': ['marketer', 'manager', 'patient'],
  'mkt-audiences': ['marketer', 'frontdesk', 'patient'], 'mkt-consent': ['manager', 'marketer', 'patient'], 'mkt-reviews': ['patient', 'marketer', 'doctor'],
  leads: ['marketer', 'doctor', 'manager'], cms: ['marketer', 'doctor', 'manager'], social: ['marketer', 'frontdesk', 'patient'],
  agents: ['marketer', 'manager', 'frontdesk'], 'mkt-settings': ['manager', 'marketer', 'billing'],
  timeclock: ['nurse', 'frontdesk', 'hr'], 'tc-timesheet': ['nurse', 'frontdesk', 'manager'], 'tc-timeoff': ['frontdesk', 'hr', 'nurse'],
  'tc-schedule': ['manager', 'nurse', 'frontdesk'], 'tc-attendance': ['nurse', 'hr', 'frontdesk'], 'tc-attendance-team': ['hr', 'manager', 'nurse'],
  'tc-team': ['manager', 'nurse', 'frontdesk'], 'tc-approvals': ['manager', 'hr', 'nurse'], 'tc-policies': ['hr', 'manager', 'billing'],
  'tc-payroll': ['billing', 'hr', 'manager'], 'tc-payrates': ['billing', 'manager', 'hr'], 'tc-settings': ['manager', 'hr', 'billing'],
  'pm-projects': ['manager', 'nurse', 'frontdesk'], 'pm-my-tasks': ['nurse', 'frontdesk', 'manager'], 'pm-calendar': ['manager', 'frontdesk', 'hr'],
  'pm-workload': ['manager', 'hr', 'nurse'], 'pm-reports': ['manager', 'billing', 'hr'], 'pm-approvals': ['manager', 'nurse', 'hr'],
  'pm-checklists': ['nurse', 'frontdesk', 'manager'], 'pm-compliance': ['manager', 'doctor', 'hr'], 'pm-handovers': ['nurse', 'doctor', 'frontdesk'],
  'pm-settings': ['manager', 'hr', 'billing'],
}
const MODULE_CAST = {
  crm: ['frontdesk', 'doctor', 'patient'], ops: ['manager', 'doctor', 'hr'], mkt: ['marketer', 'patient', 'manager'],
  tc: ['nurse', 'hr', 'manager'], pm: ['manager', 'nurse', 'frontdesk'],
}
/** Who appears for a page: by page id, else by module, else a mixed team. */
export function castFor(pageId, moduleId) {
  return CAST[pageId] || MODULE_CAST[moduleId] || ['frontdesk', 'doctor', 'manager']
}
/** "Front desk and Patients" — the people a page is mostly for, in words. */
export function castRoles(pageId, moduleId) {
  const roles = castFor(pageId, moduleId).filter((w) => w !== 'patient').slice(0, 2).map((w) => PEOPLE[w].role)
  return roles.join(' and ')
}

const EARS = new Set(['short', 'cap', 'curly'])

function Face({ p, id }) {
  const brow = p.hair === '#A9AEBB' || p.hair === '#C9CCD6' ? '#8A8E9C' : p.style === 'hijab' || p.style === 'cap' ? '#2A1B16' : p.hair
  return (
    <>
      <path d="M27.6 37.5h8.8v5.4c-2.6 1.8-6.2 1.8-8.8 0z" fill={`url(#neck${id})`} />
      {EARS.has(p.style) && (
        <>
          <ellipse cx="22.3" cy="30.2" rx="1.9" ry="2.9" fill={p.shade} />
          <ellipse cx="41.7" cy="30.2" rx="1.9" ry="2.9" fill={p.shade} />
        </>
      )}
      <path d="M22.5 28.5c0-7 4.3-11.6 9.5-11.6s9.5 4.6 9.5 11.6c0 6.4-3.6 11.6-9.5 11.6s-9.5-5.2-9.5-11.6z" fill={`url(#skin${id})`} />
      <ellipse cx="26.8" cy="33.4" rx="2" ry="1.2" fill="#E9767A" opacity="0.12" />
      <ellipse cx="37.2" cy="33.4" rx="2" ry="1.2" fill="#E9767A" opacity="0.12" />
      <path d="M26.2 25.6c1.2-.8 2.8-.9 4-.3" fill="none" stroke={brow} strokeWidth="1" strokeLinecap="round" />
      <path d="M37.8 25.6c-1.2-.8-2.8-.9-4-.3" fill="none" stroke={brow} strokeWidth="1" strokeLinecap="round" />
      {[28.3, 35.7].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy="28.6" rx="1.9" ry="1.15" fill="#FBFAF7" />
          <circle cx={x} cy="28.6" r="0.95" fill={p.iris} />
          <circle cx={x} cy="28.6" r="0.45" fill="#120D0B" />
          <circle cx={x + 0.35} cy="28.25" r="0.28" fill="#fff" />
          <path d={`M${x - 2} 28.3c1.2-1 2.8-1 4 0`} fill="none" stroke="#2A1B16" strokeWidth="0.55" strokeLinecap="round" />
        </g>
      ))}
      <path d="M32.3 29.5c.2 1.6.7 2.8 1.2 3.6-.5.5-1.4.6-2.1.4" fill="none" stroke={p.shade} strokeWidth="0.75" strokeLinecap="round" />
      <ellipse cx="32" cy="33.6" rx="1.5" ry="0.5" fill={p.shade} opacity="0.35" />
      {p.stubble && <path d="M23.4 33c.8 4.6 4 7 8.6 7s7.8-2.4 8.6-7c-2.2 2.8-5 3.6-8.6 3.6s-6.4-.8-8.6-3.6z" fill="#1E1412" opacity="0.22" />}
      <path d="M29.4 35.6c1.6 1.3 3.6 1.3 5.2 0-1.6.4-3.6.4-5.2 0z" fill={p.lips} />
      <path d="M29.8 35.9c1.4 1.1 3 1.1 4.4 0" fill="none" stroke={p.lips} strokeWidth="0.9" strokeLinecap="round" />
      <ellipse cx="32" cy="36.7" rx="1.3" ry="0.35" fill="#fff" opacity="0.18" />
    </>
  )
}

function Hair({ p, id, back }) {
  const fill = `url(#hair${id})`
  const shine = (d) => <path d={d} fill="none" stroke={p.hairLight} strokeWidth="0.9" strokeLinecap="round" opacity="0.75" />
  switch (p.style) {
    case 'bun':
      return back ? (
        <>
          <circle cx="32" cy="12.6" r="5.8" fill={fill} />
          <path d="M21.8 29c-.6-8.6 3.8-13.6 10.2-13.6s10.8 5 10.2 13.6c-1.2-1.6-1.6-4.2-1.8-6.2H23.6c-.2 2-.6 4.6-1.8 6.2z" fill={fill} />
        </>
      ) : (
        <>
          <path d="M22.6 26.8c.4-6.8 4.4-10.4 9.4-10.4s9 3.6 9.4 10.4c-2.6-3.8-5.8-5.4-9.4-5.6-3.8.2-6.8 1.8-9.4 5.6z" fill={fill} />
          {shine('M27 18.4c2.6-1.2 6-1.2 8.4.2')}
        </>
      )
    case 'wavy':
      return back ? (
        <path d="M20.6 30c-1.6-9 2.6-15.2 11.4-15.2S45 21 43.4 30c1.4 4 .8 8.6-1.6 12.4-.6-3.4-1.4-6-2.4-7.4l-14.8 0c-1 1.4-1.8 4-2.4 7.4-2.4-3.8-3-8.4-1.6-12.4z" fill={fill} />
      ) : (
        <>
          <path d="M22.2 28.2c.2-7.4 4.4-11.6 9.8-11.6 5.6 0 9.6 4 9.8 11.2-1.8-2.6-3.4-5.4-4.4-7.4-3 2.4-8.4 3.8-12.2 3.6-1.2 1.2-2.2 2.6-3 4.2z" fill={fill} />
          {shine('M26.6 19.2c3-1.6 7.2-1.6 10 .4')}
        </>
      )
    case 'bob':
      return back ? (
        <path d="M21 30c-.8-9 4-14.4 11-14.4S43.8 21 43 30c.4 3 .2 5.6-.8 7.6H21.8c-1-2-1.2-4.6-.8-7.6z" fill={fill} />
      ) : (
        <>
          <path d="M22.4 28.4c.2-7.4 4.4-11.6 9.6-11.6 5.4 0 9.4 4 9.6 10.8-3-3.6-6.8-5.8-11.8-6-2.6 1.6-5.2 3.8-7.4 6.8z" fill={fill} />
          {shine('M29 18.2c2.8-.8 5.6-.4 7.8 1.2')}
        </>
      )
    case 'curly':
      return back ? null : (
        <g fill={fill}>
          <path d="M22.4 27.4c-.4-6.6 3.8-10.8 9.6-10.8s10 4.2 9.6 10.8c-1-2.6-2-4-3-4.6-4 .8-9.2.8-13.2 0-1 .6-2 2-3 4.6z" />
          {[[24, 20.4], [27.4, 17.6], [31.4, 16.4], [35.6, 17.2], [39.2, 19.6], [41, 23], [23, 23.6]].map(([cx, cy]) => (
            <circle key={`${cx}`} cx={cx} cy={cy} r="3.1" />
          ))}
          {shine('M28 16.6c2-.8 4.4-.8 6.4.2')}
        </g>
      )
    case 'cap':
      return back ? null : (
        <>
          <path d="M22 26.4c0-6.8 4.4-10.8 10-10.8s10 4 10 10.8c-3-1.6-6.4-2.2-10-2.2s-7 .6-10 2.2z" fill={p.cap} />
          <path d="M22.4 25.6c3-1.4 6.2-2 9.6-2s6.6.6 9.6 2" fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.5" />
          <path d="M41.2 24.6l2.6 1.4-.4 2.6" fill="none" stroke={p.cap} strokeWidth="1.2" strokeLinecap="round" />
        </>
      )
    case 'hijab':
      return back ? (
        <path d="M18.6 34c-1-11.4 5.2-19 13.4-19s14.4 7.6 13.4 19c-.4 5-1.6 9-3.4 12.4H22c-1.8-3.4-3-7.4-3.4-12.4z" fill={fill} />
      ) : (
        <>
          <path d="M21.8 31c-.2-8.6 4.6-13.6 10.2-13.6S42.4 22.4 42.2 31c-1.4-4.6-2.8-6.6-4.4-7.6-3.6-1.4-8-1.4-11.6 0-1.6 1-3 3-4.4 7.6z" fill={fill} />
          <path d="M22.6 35.4c1.8 4.8 5.2 7.4 9.4 7.4s7.6-2.6 9.4-7.4c.8 4.2-.2 8.4-2 11.2H24.6c-1.8-2.8-2.8-7-2-11.2z" fill={fill} />
          {shine('M25.4 20.4c3.6-2.4 9.6-2.4 13.2 0')}
        </>
      )
    default: // short
      return back ? null : (
        <>
          <path d="M22.2 28.2c-.6-7.4 3.6-12 9.8-12s10.4 4.6 9.8 12c-.8-2.6-1.6-4.4-2.6-5.4-3.6.8-10.8.8-14.4 0-1 1-1.8 2.8-2.6 5.4z" fill={fill} />
          {shine('M25.6 19.6c2.8-1.4 9.8-1.4 12.8.2')}
        </>
      )
  }
}

function Clothes({ p, id }) {
  const body = <path d="M6 64c1.4-11 10.6-17.4 26-17.4S56.6 53 58 64z" fill={`url(#cloth${id})`} />
  switch (p.neck) {
    case 'coat':
      return (
        <>
          {body}
          <path d="M27 46.8l5 7.4 5-7.4c-1.6-.4-3.2-.6-5-.6s-3.4.2-5 .6z" fill="#3F8FB5" />
          <path d="M27 46.8l-3.4 2 4.6 15.2h1.6zM37 46.8l3.4 2-4.6 15.2h-1.6z" fill="#E4E7F0" />
          <path d="M25.2 48.6c-2.4 4.6-2.2 9 1.4 11.4M38.8 48.6c1.6 3.4 1.6 6.4.4 8.6" fill="none" stroke="#33375A" strokeWidth="1.3" strokeLinecap="round" />
          <circle cx="27.6" cy="60.4" r="1.9" fill="#9DA2C0" stroke="#33375A" strokeWidth="0.6" />
        </>
      )
    case 'collar':
      return (
        <>
          {body}
          <path d="M25.6 46.8l6.4 6.6 6.4-6.6-2.8-1.4-3.6 3-3.6-3z" fill="#155C62" />
          <path d="M32 53.4V64" stroke="#155C62" strokeWidth="0.8" opacity="0.5" />
        </>
      )
    case 'vneck':
      return (
        <>
          {body}
          <path d="M27.2 46.6l4.8 6.4 4.8-6.4" fill="none" stroke="#1F5F80" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="36.5" y="54" width="5" height="3.4" rx="0.8" fill="#1F5F80" opacity="0.5" />
        </>
      )
    case 'lapels':
      return (
        <>
          {body}
          <path d="M27 46.6l5 7.6 5-7.6c-1.6-.4-3.2-.6-5-.6s-3.4.2-5 .6z" fill="#F4F5FA" />
          <path d="M27 46.6l-3 1.8 5.4 9-1-6.2zM37 46.6l3 1.8-5.4 9 1-6.2z" fill="#11143A" opacity="0.55" />
        </>
      )
    case 'cardigan':
      return (
        <>
          {body}
          <path d="M27.4 46.8l4.6 5.8 4.6-5.8c-1.4-.4-3-.6-4.6-.6s-3.2.2-4.6.6z" fill="#FFFFFF" />
          <path d="M32 52.6V64" stroke="#A8484A" strokeWidth="0.7" />
          <circle cx="33.2" cy="56" r="0.7" fill="#FFFFFF" />
          <circle cx="33.2" cy="60" r="0.7" fill="#FFFFFF" />
        </>
      )
    default: // crew
      return (
        <>
          {body}
          <path d="M26.4 47c1.2 3.2 3.2 5 5.6 5s4.4-1.8 5.6-5" fill="none" stroke="#11143A" strokeWidth="0.9" opacity="0.25" />
        </>
      )
  }
}

function Extras({ p }) {
  return (
    <>
      {p.beard && (
        <>
          <path d="M23 32.4c.6 5.4 4.2 8.4 9 8.4s8.4-3 9-8.4c-1.6 2.2-4 3-6 2.8-.8.6-1.8.9-3 .9s-2.2-.3-3-.9c-2 .2-4.4-.6-6-2.8z" fill="#C3C6D0" />
          <path d="M29.6 35.8c1.4.9 3.4.9 4.8 0" fill="none" stroke="#8E5B4A" strokeWidth="0.9" strokeLinecap="round" />
        </>
      )}
      {p.glasses && (
        <g fill="#fff" fillOpacity="0.18" stroke={p.style === 'bob' ? '#8E3B5A' : '#1B1F4B'} strokeWidth="0.9">
          <rect x="25.4" y="26.6" width="5.9" height="4.2" rx="1.6" />
          <rect x="32.7" y="26.6" width="5.9" height="4.2" rx="1.6" />
          <path d="M31.3 28.2h1.4M25.4 28l-2.8-.8M38.6 28l2.8-.8" fill="none" />
        </g>
      )}
      {p.earrings && (
        <>
          <circle cx="22.9" cy="32.2" r="0.9" fill={p.earrings} />
          <circle cx="41.1" cy="32.2" r="0.9" fill={p.earrings} />
        </>
      )}
      {p.headset && (
        <>
          <path d="M21.4 29c-.4-9.2 4.4-14 10.6-14s11 4.8 10.6 14" fill="none" stroke="#33375A" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="19.6" y="27" width="3.4" height="5.6" rx="1.5" fill="#33375A" />
          <rect x="41" y="27" width="3.4" height="5.6" rx="1.5" fill="#33375A" />
          <path d="M21.6 32.4c.6 3.6 3 5 6.4 5" fill="none" stroke="#33375A" strokeWidth="1" strokeLinecap="round" />
          <circle cx="28.4" cy="37.4" r="1.1" fill="#33375A" />
        </>
      )}
    </>
  )
}

export function Character({ who, className = '', pointer }) {
  const id = useId().replace(/:/g, '')
  const p = PEOPLE[who] || PEOPLE.doctor
  return (
    <span className={`ta-float ${className}`} title={p.role}>
      <svg viewBox="0 0 64 64" className="ta-character" aria-hidden="true">
        <defs>
          <radialGradient id={`bg${id}`} cx="35%" cy="25%" r="80%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`skin${id}`} cx="42%" cy="38%" r="65%">
            <stop offset="0%" stopColor={p.light} />
            <stop offset="65%" stopColor={p.skin} />
            <stop offset="100%" stopColor={p.shade} />
          </radialGradient>
          <linearGradient id={`neck${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={p.shade} />
            <stop offset="100%" stopColor={p.skin} />
          </linearGradient>
          <linearGradient id={`hair${id}`} x1="0.3" y1="0" x2="0.7" y2="1">
            <stop offset="0%" stopColor={p.hairLight} />
            <stop offset="55%" stopColor={p.hair} />
            <stop offset="100%" stopColor={p.hair} />
          </linearGradient>
          <linearGradient id={`cloth${id}`} x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0%" stopColor={p.cloth[0]} />
            <stop offset="100%" stopColor={p.cloth[1]} />
          </linearGradient>
          <clipPath id={`clip${id}`}><circle cx="32" cy="32" r="32" /></clipPath>
        </defs>
        <g clipPath={`url(#clip${id})`}>
          <rect width="64" height="64" fill={p.bg} />
          <rect width="64" height="64" fill={`url(#bg${id})`} />
          {/* the person, scaled up so the face fills the circle like a portrait */}
          <g transform="translate(32 30) scale(1.32) translate(-32 -29)">
            <Hair p={p} id={id} back />
            <g transform="translate(0 -3.6)"><Clothes p={p} id={id} /></g>
            <Face p={p} id={id} />
            <Hair p={p} id={id} />
            <Extras p={p} />
          </g>
        </g>
      </svg>
      {pointer && <span className={`ta-pointer ta-pointer-${pointer}`} style={{ background: p.bg }} />}
    </span>
  )
}
