import { useEffect } from 'react'
import { Button, INPUT, formatPhone } from '../crm/ui'

/** Plain page for another office. The practice is the heading; nothing here leads into the app. */
export function Frame({ practice, title, wide = false, children }) {
  useEffect(() => {
    const before = document.title
    document.title = practice?.name ? `Referral · ${practice.name}` : 'Referral'
    return () => { document.title = before }
  }, [practice?.name])
  return (
    <div className="min-h-screen bg-mist-25 px-4 py-6 sm:py-10">
      <main className={`mx-auto w-full ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
        {practice && (
          <p className="m-0 mb-3 text-[13.5px] text-mist-700">
            <b className="font-semibold text-ink-950">{practice.name}</b>
            {practice.phone && <> · <a className="text-brand-700" href={`tel:${practice.phone}`}>{formatPhone(practice.phone)}</a></>}
          </p>
        )}
        {wide ? children : <Box title={title} main>{children}</Box>}
        <p className="m-0 mt-6 text-[12px] text-mist-600">Private health information. If this is not for your office, close the page and call the practice.</p>
      </main>
    </div>
  )
}

export function Box({ title, main = false, children }) {
  const Title = main ? 'h1' : 'h2'
  return (
    <section className="rounded-[5px] border border-mist-200 bg-white p-5">
      {title && <Title className={`m-0 mb-3 break-words font-semibold text-ink-950 ${main ? 'text-[20px]' : 'text-[15px]'}`}>{title}</Title>}
      {children}
    </section>
  )
}

export function CodeInput({ value, onChange }) {
  return (
    <label className="block text-[12.5px] font-semibold text-navy">
      Code from the email
      <input
        className={`${INPUT} block max-w-[180px] font-mono tracking-[0.2em]`}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="123456"
        autoFocus
      />
    </label>
  )
}

export function Submit({ busy, children }) {
  return <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? 'Please wait…' : children}</Button>
}
