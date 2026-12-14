import { useState } from 'react'
import { Button, ConfirmModal, Empty, Loading, useAsync } from '../crm/ui'
import { tools } from './toolsApi'

/**
 * AI tools need the AI key on the server and a signed BAA with the AI provider (people write and
 * upload patient information here). Until both are in place, this explains what's missing.
 */
export default function AiGate({ children }) {
  const status = useAsync(() => tools.aiStatus(), [])
  const [ask, setAsk] = useState(false)
  const [err, setErr] = useState('')
  if (status.loading && !status.data) return <Loading />
  const s = status.data
  if (!s) return <Empty title="Couldn't check the AI setup">{status.error}</Empty>
  if (!s.configured) {
    return <Empty title="AI isn't set up yet">The server has no AI key. Ask the person who runs Utessa for your practice to add it.</Empty>
  }
  if (!s.baaConfirmed) {
    return (
      <>
        <Empty
          title="Confirm the AI provider BAA first"
          action={s.canConfirmBaa ? <Button onClick={() => setAsk(true)}>Confirm the BAA is signed</Button> : null}
        >
          {s.canConfirmBaa
            ? 'What people write and upload here often includes patient information. Under HIPAA, the practice needs a signed Business Associate Agreement (BAA) with the AI provider (Anthropic) before using AI tools.'
            : 'Your practice owner or admin must first confirm the practice signed a Business Associate Agreement (BAA) with the AI provider. Ask them to open this page.'}
          {err && <span className="mt-2 block text-danger-600">{err}</span>}
        </Empty>
        <ConfirmModal
          open={ask}
          danger={false}
          title="Confirm the AI provider BAA is signed?"
          message="Confirm only if the practice has a signed Business Associate Agreement with the AI provider (Anthropic). Your name and the date are saved. This is the same confirmation used for AI meeting notes."
          confirmLabel="Confirm"
          onClose={() => setAsk(false)}
          onConfirm={async () => {
            setAsk(false)
            try {
              await tools.confirmBaa(true)
              status.reload()
            } catch (e) {
              setErr(e.message)
            }
          }}
        />
      </>
    )
  }
  return children
}
