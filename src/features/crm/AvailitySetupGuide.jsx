import { Alert, Button, Modal } from './ui'

const EXTEND = 'https://build.availity.com'

function Ext({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 hover:underline">{children}</a>
}

/** Every step a new practice takes, from no Availity account to its first real check. */
const PARTS = [
  {
    title: 'Before you start',
    steps: [
      { title: 'Choose who does this', lines: ['It should be a person who may sign contracts and add a payment card for your practice.'] },
      {
        title: 'Have these ready',
        lines: ['Legal name, address and tax ID (EIN) of your practice', 'Practice NPI (10 digits)', 'Name, phone and email of the person who receives the bills', 'A credit card: Availity charges it every month for the checks you made', 'A password manager, to keep the keys safe'],
      },
    ],
  },
  {
    title: 'On Availity’s website',
    steps: [
      { title: 'Create an account or sign in', lines: [<>Open <Ext href={EXTEND}>build.availity.com</Ext>. If your practice already uses Availity Essentials, sign in with that login.</>] },
      {
        title: 'Add your practice',
        lines: [
          'New to Availity: click Register Org at the top and enter your practice’s details. Availity may need time to approve it.',
          'Already on Availity: do not register again. Ask your Availity administrator to add you as an administrator.',
        ],
      },
      { title: 'Choose the Pay as You Go plan', lines: ['Open Pricing and choose Pay as You Go. Read the agreement, sign it and add the card.', 'Check that you also have a signed BAA with Availity. If you can’t find it, ask Availity Support.'] },
      { title: 'Ask if you may use your keys in Utessa', lines: ['Write to Availity Support: “May our practice enter its production credentials in Utessa, our practice management software, to run eligibility checks?” Keep the answer.'] },
      { title: 'Create your keys', lines: ['Open Access Hub, choose your practice and click Generate New Credential.'] },
      {
        title: 'Save both keys',
        lines: [
          'Copy the Client ID, save it in your password manager, then do the same with the Client Secret. Availity may show the secret only once.',
          'Nothing is copied? Allow the clipboard for the site in your browser, or try another browser.',
          'Never send the keys by email or chat.',
        ],
      },
    ],
  },
  {
    title: 'In Utessa',
    steps: [
      { title: 'Connect your account', lines: ['On this page, click Connect Availity and choose Real patients.', 'Paste the Client ID and the Client Secret.', 'Start with a low number for “Most real checks in a month”, such as 5.', 'Tick the agreement box only if the agreement and the BAA are signed. Then click Test and save.'] },
      { title: 'Enter your practice numbers', lines: ['Fill in Practice NPI and Practice tax ID, then click Save. Leave the two automatic checks off for now.'] },
      { title: 'Make one check', lines: ['Open one of your patients and click Add insurance in the Insurance card. Choose the insurer from the list and copy the member ID from the card.', 'Click Check now. The answer can take up to 2 minutes. Availity charges for it.', 'Compare it with the answer on Availity’s own website.'] },
      { title: 'Finish', lines: ['If the answer is right, click Change and raise the monthly number.', 'Turn on the automatic checks if you want them. They count and cost the same as the others.'] },
    ],
  },
]

const HELP = [
  ['Availity did not accept these keys', 'Copy both keys again. Keys from Availity’s Sandbox page work only with Sandbox test.'],
  ['Real patients is not in the list', 'Checks for real patients are not open in Utessa yet. Contact Utessa support.'],
  ['Availity’s firewall blocks Utessa’s server', 'Your keys may be right. Contact Utessa support.'],
  ['Your insurer is not in the list', 'Your Availity plan may not include it. Ask Availity Support.'],
  ['This insurer also needs…', 'Add the detail it names to the patient or to this page, then check again.'],
]

export default function AvailitySetupGuide({ open, onClose, onConnect }) {
  return (
    <Modal
      open={open}
      title="How to set up Availity"
      subtitle="Your practice uses its own Availity account and pays Availity for its own checks."
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          {onConnect && <Button onClick={onConnect}>I have my keys</Button>}
        </>
      )}
    >
      <div className="space-y-6">
        {PARTS.map((part, at) => {
          const start = 1 + PARTS.slice(0, at).reduce((sum, p) => sum + p.steps.length, 0)
          return (
            <section key={part.title}>
              <h3 className="m-0 mb-2 text-[14px] font-semibold text-brand-700">{part.title}</h3>
              <ol start={start} className="m-0 list-decimal space-y-3 pl-6 text-[13.5px] text-navy marker:font-semibold">
                {part.steps.map((s) => (
                  <li key={s.title} className="pl-1">
                    <span className="font-semibold">{s.title}</span>
                    {s.lines.length === 1 ? <p className="m-0 mt-0.5 text-mist-800">{s.lines[0]}</p> : (
                      <ul className="m-0 mt-0.5 list-disc space-y-0.5 pl-4 text-mist-800">
                        {s.lines.map((line, i) => <li key={i}>{line}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )
        })}
        <Alert tone="info">
          Want to try it first? On Availity’s Sandbox page, create sandbox keys and connect them here as Sandbox test. It is free, needs no plan, and uses made-up patients.
        </Alert>
        <section>
          <h3 className="m-0 mb-2 text-[14px] font-semibold text-brand-700">If something goes wrong</h3>
          <dl className="m-0 space-y-2 text-[13.5px]">
            {HELP.map(([what, fix]) => (
              <div key={what}>
                <dt className="font-semibold text-navy">{what}</dt>
                <dd className="m-0 text-mist-800">{fix}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Modal>
  )
}
