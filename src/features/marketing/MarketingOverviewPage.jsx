import { useNavigate } from 'react-router-dom'
import { Alert, AppLink, Card, DataTable, Kpi, PageHeader, fmtDate, useAsync, useCanOpen } from '../crm/ui'
import { mkt } from './marketingApi'
import { CampaignStatus, channelLabel, fmtPct, purposeLabel } from './mktShared'

/** Marketing home: the last 30 days at a glance, what is left to set up, and recent campaigns. */
export default function MarketingOverviewPage() {
  const navigate = useNavigate()
  const canOpen = useCanOpen()
  const { data: o, loading, error } = useAsync(() => mkt.overview(), [])
  const go = (path) => (canOpen(path) ? () => navigate(path) : undefined)

  const columns = [
    { key: 'name', label: 'Campaign', locked: true, render: (c) => <span className="font-semibold">{c.name}</span> },
    { key: 'channel', label: 'Type', render: (c) => `${purposeLabel(c.purpose)} ${channelLabel(c.channel).toLowerCase()}` },
    { key: 'status', label: 'Status', render: (c) => <CampaignStatus value={c.status} /> },
    { key: 'sent', label: 'Sent', align: 'right', render: (c) => c.stats?.sent ?? 0 },
    { key: 'booked', label: 'Booked visits', align: 'right', render: (c) => c.stats?.booked ?? 0 },
    { key: 'sentAt', label: 'Date', render: (c) => fmtDate(c.sentAt || c.scheduledAt || c.createdAt) },
  ]

  return (
    <div>
      <PageHeader title="Marketing" subtitle="Reach patients the right way: with consent, at the right hour, and with no health details in the message." />
      <Alert>{error}</Alert>
      {o?.setupMissing?.length > 0 && (
        <Card title="Finish setup" subtitle="These are needed before messages can go out." className="mb-4">
          <ul className="m-0 list-disc space-y-1 pl-5 text-[13.5px] text-navy">
            {o.setupMissing.map((m) => <li key={m}>{m}</li>)}
          </ul>
          {canOpen('/app/marketing/settings') && <AppLink to="/app/marketing/settings" className="mt-3 inline-block text-[13px] font-semibold text-brand-700 underline">Open marketing settings</AppLink>}
        </Card>
      )}
      <h2 className="m-0 mb-2 text-[13px] font-semibold uppercase tracking-wide text-mist-500">Last 30 days</h2>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Messages sent" value={o?.sent30} hint={o ? `${o.skipped30} skipped by the rules` : null} onClick={go('/app/email-campaigns')} />
        <Kpi label="Visits booked after a message" value={o?.booked30} hint={o ? `${o.converted30} leads became patients` : null} />
        <Kpi label="Opt-outs" value={o?.optOuts30} hint={o ? (o.sent30 ? `${fmtPct(o.optOuts30, o.sent30)} of messages sent` : 'From replies, links and staff') : null} tone={o?.optOuts30 ? 'amber' : 'teal'} onClick={go('/app/marketing/consent?tab=optouts')} />
        <Kpi label="Review requests" value={o?.reviewsRequested30}
          hint={o ? (o.reviewAverage != null ? `Average rating ${o.reviewAverage.toFixed(1)} · ${o.openFollowUps} to follow up` : `${o.openFollowUps} to follow up`) : null}
          tone={o?.openFollowUps ? 'amber' : 'teal'} onClick={go('/app/marketing/reviews')} />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Patients OK for marketing texts" value={o?.consentMarketingSms} hint="Written consent on file" onClick={go('/app/marketing/consent')} />
        <Kpi label="Patients OK for marketing emails" value={o?.consentMarketingEmail} hint="Consent on file" onClick={go('/app/marketing/consent')} />
        <Kpi label="Providers in outreach" value={o?.providerLeadsActive} hint={o ? `${o.providerLeadsDue} with a step due` : null} tone={o?.providerLeadsDue ? 'amber' : 'teal'} onClick={go('/app/provider-leads')} />
        <Kpi label="Campaigns" value={o?.campaigns30} hint="Sent or scheduled" onClick={go('/app/email-campaigns')} />
      </div>
      <Card title="Recent campaigns" bodyClassName="p-0">
        <DataTable
          columns={columns}
          rows={o?.recentCampaigns || []}
          loading={loading}
          empty="No campaigns yet."
          selectable={false}
          onRowClick={canOpen('/app/email-campaigns') ? (c) => navigate(`/app/email-campaigns/${c.id}`) : undefined}
        />
      </Card>
    </div>
  )
}
