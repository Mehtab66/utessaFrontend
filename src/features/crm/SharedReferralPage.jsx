import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Shared } from '../outside/OutsideReferralPage'
import { forgetLink } from '../outside/outsideApi'
import { useDetailCrumb } from '../../shared/ui/detailCrumb'
import { crm } from './crmApi'
import { Alert, Button, Card, Loading } from './ui'

/**
 * A referral that came by secure link, opened inside Utessa. It stays with the sending practice until our
 * practice is checked in the Utessa network; then it is a normal referral in the list, and this address leads there.
 */
export default function SharedReferralPage() {
  const { linkId } = useParams()
  return <Opened key={linkId} linkId={linkId} />
}

function Opened({ linkId }) {
  const navigate = useNavigate()
  const [opened, setOpened] = useState(null)
  const [error, setError] = useState('')
  const [visit, setVisit] = useState(0)
  const back = () => navigate('/app/crm/referrals')
  useDetailCrumb(opened?.view.patientName || (error ? 'Referral' : null))

  useEffect(() => { forgetLink() }, []) // the secret from the email is not needed any more
  useEffect(() => {
    let gone = false
    crm.openWaiting(linkId).then((o) => {
      if (gone) return
      if (o.referralId) navigate(`/app/crm/referrals/${o.referralId}`, { replace: true })
      else setOpened(o)
    }).catch((err) => { if (!gone) setError(err.message) })
    return () => { gone = true }
  }, [linkId, visit, navigate])

  // The short session is over, or the referral just moved into the list: ask again
  const again = useCallback(() => { setOpened(null); setVisit((n) => n + 1) }, [])

  if (error) {
    return (
      <div>
        <Alert>{error}</Alert>
        <Button variant="secondary" onClick={back}>Back to referrals</Button>
      </div>
    )
  }
  if (!opened) return <Loading />
  return <Shared key={opened.session} inApp session={opened.session} first={opened.view} onEnded={again} onClose={back} footer={<NextTime />} />
}

/** How the next referrals come straight into the list. */
function NextTime() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  useEffect(() => { crm.networkMe().then((me) => setStatus(me.status)).catch(() => {}) }, [])
  if (!status || status === 'VERIFIED') return null
  const [title, text, button] = status === 'PENDING'
    ? ['Utessa still has to check your practice', 'After the phone check, this referral and the next ones come straight into your list.', 'See the check']
    : ['Get referrals straight into your list', 'Join the Utessa network. It is free, and Utessa checks your practice with one phone call.', 'Join the Utessa network']
  return (
    <Card title={title}>
      <p className="m-0 text-[13.5px] text-navy">{text}</p>
      <Button variant="secondary" size="sm" className="mt-3" onClick={() => navigate('/app/crm/referrals?network=1')}>{button}</Button>
    </Card>
  )
}
