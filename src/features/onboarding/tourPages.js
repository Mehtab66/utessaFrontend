/*
 * What the guided tour says on each page, keyed by the page id from the sidebar (roles.js).
 * A page without an entry here still gets a step: its sidebar label and short description.
 */

export const TOUR_MODULE_INFO = {
  crm: { name: 'Patient Access', color: '#2BBFBF', intro: 'Patient leads, calls, referrals and appointments, all on one patient record.' },
  ops: { name: 'Operations', color: '#2F5D78', intro: 'Providers, staff, vendors and documents, with reminders before anything expires.' },
  mkt: { name: 'Marketing', color: '#7F88DD', intro: 'Campaigns, reviews and referral outreach, with consent tracked for you.' },
  tc: { name: 'Time Clock', color: '#E5AE1B', intro: 'Clocking in and out, timesheets, time off and payroll.' },
  pm: { name: 'Projects', color: '#4F7FD8', intro: 'Projects and tasks on a board, with checklists, reminders and reports.' },
}
export const TOUR_ORDER = ['crm', 'ops', 'mkt', 'tc', 'pm']

export const TOUR_PAGES = {
  /* ── CRM ── */
  'crm-dashboard': {
    text: 'Your pipeline at a glance: new leads, today’s appointments, open referrals and tasks that need you.',
    points: ['Spot overdue follow-ups first thing', 'Click any number to open that list'],
  },
  'crm-call-desk': {
    text: 'Answer incoming calls here. Utessa looks up the caller so you see who it is before you say hello.',
    points: ['Caller lookup by phone number', 'Log the call outcome in a click', 'Turn a new caller into a lead'],
  },
  'crm-phone': {
    text: 'Your practice phone inbox: voicemails and text messages in one place.',
    points: ['Listen to voicemail and reply by text', 'Call any contact in a click'],
  },
  'crm-leads': {
    text: 'Every new inquiry starts here. Work each lead from first contact until the visit is booked.',
    points: ['Add a lead or import a spreadsheet', 'Set status, priority and owner', 'Plan the next follow-up'],
  },
  'crm-patients': {
    text: 'Everyone under your care. A lead becomes a patient on the same record, so no history is lost.',
    points: ['Open a patient to see calls, visits and notes', 'Search and filter the whole list'],
  },
  'crm-recalls': {
    text: 'Win back missed and cancelled visits before they turn into lost patients.',
    points: ['See no-shows and cancellations together', 'Call or text to rebook'],
  },
  'crm-referral-dashboard': {
    text: 'What needs attention today, how fast patients are booked and how many reports came back.',
    points: ['Start with the late referrals', 'See why offices decline'],
  },
  'crm-referrals': {
    text: 'Referrals going out and coming in, followed until the report is back.',
    points: ['Send a referral by fax and see when it is delivered', 'Track each referral to a booked visit', 'See which partners send the most'],
  },
  'crm-referral-reports': {
    text: 'Who sends you patients, where yours go, who was lost and what your visits to doctors brought.',
    points: ['Compare offices, doctors, services and insurance', 'Open a lost patient and win them back'],
  },
  'crm-faxes': {
    text: 'Every fax in one list. RingCentral faxes arrive on their own, and you can upload scans.',
    points: ['Turn a fax into a referral', 'Add a report to the referral it belongs to', 'Split one file with several patients'],
  },
  'crm-opportunities': {
    text: 'Treatment plans and their value, so you can see what is likely to be booked next.',
    points: ['Move plans through stages', 'Track expected value by stage'],
  },
  'crm-appointments': {
    text: 'Visits that are scheduled and coming up, in a list or on the calendar.',
    points: ['Book, move or cancel visits', 'See today’s schedule at a glance'],
  },
  'crm-tasks': {
    text: 'Follow-ups and call-backs for your team, linked to the patient they are about.',
    points: ['Due today and overdue first', 'Assign tasks to anyone on the team'],
  },
  'crm-call-analytics': {
    text: 'How calls are answered, documented and turned into booked patients.',
    points: ['Missed calls and busy hours', 'Results by person and by source'],
  },
  'crm-targets': {
    text: 'Set goals for each person, like calls made or visits booked, and watch progress.',
    points: ['Monthly or weekly targets', 'See who is ahead or behind'],
  },
  'crm-integrations': {
    text: 'Connect your phone system and other tools so calls and texts flow into the CRM.',
    points: ['Connect RingCentral', 'See the status of each connection'],
  },

  /* ── Operations ── */
  creds: {
    text: 'Every provider with their licenses, DEA and other credentials, and when each one expires.',
    points: ['Add providers and upload documents', 'Get reminders before anything expires'],
  },
  'creds-compliance': {
    text: 'Open compliance items for every provider in one list, so nothing is missed.',
    points: ['Expired and expiring items first', 'Open the provider to fix an item'],
  },
  'creds-checks': {
    text: 'Everyone who works here, checked against the federal exclusion lists and the NPI registry.',
    points: ['New lists are checked by themselves', 'You decide about each possible match'],
  },
  'creds-payers': {
    text: 'Insurance enrollment for each provider and payer, including re-credentialing dates.',
    points: ['Track each application’s status', 'View it as a provider × payer matrix'],
  },
  'creds-groups': {
    text: 'Your legal groups and offices, entered once and used in every payer application.',
    points: ['Add tax IDs and group NPIs', 'Add offices with their hours'],
  },
  'creds-import': {
    text: 'Add many providers at once from a spreadsheet.',
    points: ['Upload a CSV or Excel file', 'Providers already here are found by NPI'],
  },
  'creds-privileges': {
    text: 'Hospital and facility appointments for your providers, with reappointment dates.',
    points: ['One row per provider and facility', 'Reminders before reappointment'],
  },
  'creds-trackers': {
    text: 'CME, education, malpractice and contracts for each provider.',
    points: ['Track hours and due dates', 'Keep proof attached to each item'],
  },
  staff: {
    text: 'Records for your whole team: role, start date, documents and onboarding.',
    points: ['Add staff one by one', 'Open a person to see their full record'],
  },
  'staff-onboarding': {
    text: 'New-hire checklists and performance reviews, so every hire is set up the same way.',
    points: ['Checklists for new staff', 'Schedule and record reviews'],
  },
  'staff-import': {
    text: 'Add many staff at once from a spreadsheet.',
    points: ['Upload a CSV or Excel file', 'Check rows before they are saved'],
  },
  vendors: {
    text: 'Your vendors and whether each one has a signed BAA.',
    points: ['Add vendors and contacts', 'See missing or expiring BAAs'],
  },
  'vendor-invoices': {
    text: 'Invoices from every vendor: what is due, overdue, disputed and paid.',
    points: ['Upload the invoice PDF', 'Mark invoices paid or disputed'],
  },
  'vendor-specialties': {
    text: 'Templates that set up vendor folders and intake for each specialty.',
    points: ['Pick a specialty to start from', 'Edit folders to fit your practice'],
  },
  docvault: {
    text: 'A secure place for contracts, policies and other practice files.',
    points: ['Upload and organize files', 'Find any document fast'],
  },
  resources: {
    text: 'Shared SOPs and templates your team can open any time.',
    points: ['Keep how-to guides in one place', 'Everyone sees the latest version'],
  },
  training: {
    text: 'Required training for your staff and how far each person has got.',
    points: ['Assign courses to roles', 'See who is overdue'],
  },
  inventory: {
    text: 'Supplies on hand and when to reorder.',
    points: ['Set reorder levels', 'See what is running low'],
  },

  /* ── Marketing ── */
  'mkt-overview': {
    text: 'How your marketing did in the last 30 days, and what is left to set up.',
    points: ['Messages sent, opened and replied', 'Setup steps you have not finished'],
  },
  email: {
    text: 'Text and email campaigns to your patients and leads, with results for each one.',
    points: ['Write once, send to an audience', 'See opens, clicks and replies'],
  },
  'mkt-automations': {
    text: 'Send one message automatically when a rule matches, like a birthday or a missed visit.',
    points: ['Pick a trigger and a message', 'Turn rules on or off any time'],
  },
  'mkt-audiences': {
    text: 'Saved groups of people to send to, and message templates you use often.',
    points: ['Build audiences from CRM leads and patients', 'Save templates for quick sending'],
  },
  'mkt-consent': {
    text: 'Who agreed to get texts or emails, and who opted out.',
    points: ['Opt-outs are respected everywhere', 'A full record for audits'],
  },
  'mkt-reviews': {
    text: 'Ask patients for reviews and follow up with anyone who had a poor visit.',
    points: ['Send review requests after visits', 'See ratings as they come in'],
  },
  leads: {
    text: 'Referring doctors you are reaching out to, and where each one stands.',
    points: ['Track every contact and reply', 'Move partners through stages'],
  },
  cms: {
    text: 'Find providers in the free national NPI registry, like cardiologists near you.',
    points: ['Search by type and area', 'Add a result to Provider outreach'],
  },
  social: {
    text: 'Plan your social media posts on a calendar.',
    points: ['Draft posts ahead of time', 'See the month at a glance'],
  },
  agents: {
    text: 'Automated helpers that do outreach work for you, like follow-up messages.',
    points: ['Pick what each agent does', 'Review what they sent'],
  },
  'mkt-settings': {
    text: 'Your practice address, quiet hours and the rules every message must follow.',
    points: ['Set hours when no texts go out', 'See a record of every change'],
  },

  /* ── Time Clock ── */
  timeclock: {
    text: 'Clock in, start and end breaks, and clock out, from any device.',
    points: ['One click to clock in or out', 'Breaks are tracked for you'],
  },
  'tc-timesheet': {
    text: 'Your hours for this pay period, day by day.',
    points: ['Check your hours before you submit', 'Ask for a fix if a punch is wrong'],
  },
  'tc-timeoff': {
    text: 'Ask for time off and see what you have left.',
    points: ['Request days off in a few clicks', 'See approved and pending requests'],
  },
  'tc-schedule': {
    text: 'Planned shifts for the week, so everyone knows when they work.',
    points: ['Build the week’s shifts', 'Staff see their own schedule'],
  },
  'tc-attendance': {
    text: 'Your attendance points, like late arrivals or missed shifts.',
    points: ['See your points and why', 'Know where you stand'],
  },
  'tc-attendance-team': {
    text: 'Attendance points, steps and rules for the whole team.',
    points: ['See who is close to a warning', 'Set your point rules'],
  },
  'tc-team': {
    text: 'Who is clocked in right now. It updates every 30 seconds.',
    points: ['Click someone to open their timesheet'],
  },
  'tc-approvals': {
    text: 'Review your team’s timesheets and approve them for payroll.',
    points: ['Spot missing punches and overtime', 'Approve one or many at once'],
  },
  'tc-policies': {
    text: 'Time off rules, holidays and which requests are approved on their own.',
    points: ['Set how PTO is earned', 'Add your practice holidays'],
  },
  'tc-payroll': {
    text: 'Pay periods and the payroll file for your payroll provider.',
    points: ['Close a pay period', 'Download the payroll export'],
  },
  'tc-payrates': {
    text: 'Hourly rates used to work out gross pay in payroll.',
    points: ['A new rate starts on the date you pick', 'Earlier days keep the old rate'],
  },
  'tc-settings': {
    text: 'Pay period, overtime and break rules for your practice.',
    points: ['Choose weekly or every two weeks', 'Set overtime and break rules'],
  },

  /* ── Projects ── */
  'pm-projects': {
    text: 'Every project, who owns it and how far along it is.',
    points: ['Start from a practice template', 'Open a project to see its task board'],
  },
  'pm-my-tasks': {
    text: 'Tasks given to you across every project, sorted by due date.',
    points: ['Overdue and due today first', 'Mark tasks done as you go'],
  },
  'pm-calendar': {
    text: 'Project tasks and due dates on a calendar.',
    points: ['See busy weeks ahead', 'Open a task from the calendar'],
  },
  'pm-workload': {
    text: 'How much work each person has, so nobody is overloaded.',
    points: ['Open tasks per person', 'Move work to balance the team'],
  },
  'pm-reports': {
    text: 'Reports on projects and tasks: what got done and what is late.',
    points: ['Progress by project', 'Late tasks by person'],
  },
  'pm-approvals': {
    text: 'Requests that need a lead’s OK before a task changes.',
    points: ['Approve or decline in a click'],
  },
  'pm-checklists': {
    text: 'Today’s opening and closing lists for the practice, with sign-off.',
    points: ['Tick items as you finish them', 'See who signed off each list'],
  },
  'pm-compliance': {
    text: 'Recurring compliance work, like inspections and renewals, on a calendar.',
    points: ['Never miss a due date', 'Reminders go to the owner'],
  },
  'pm-handovers': {
    text: 'Notes passed from one shift to the next, so nothing is dropped.',
    points: ['Write a handover at the end of a shift', 'Read what the last shift left'],
  },
  'pm-settings': {
    text: 'Statuses, templates, checklists and reminders for every project.',
    points: ['Make projects fit how you work', 'See the audit trail'],
  },
}
