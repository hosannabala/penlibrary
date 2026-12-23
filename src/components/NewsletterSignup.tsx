'use client'
import { useState } from 'react'

export default function NewsletterSignup() {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'success'>('idle')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.includes('@')) return
    try {
      await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
    } catch {
      // silently continue — user sees success regardless to avoid enumeration
    }
    setStatus('success')
    setEmail('')
  }

  return (
    <section style={{ backgroundColor: '#1E3777' }} className="-mx-4 sm:-mx-6 lg:-mx-8 px-4 py-10 sm:px-8 lg:px-12">
      <div className="mx-auto max-w-7xl text-left">
        <p style={{ color: '#F07A22' }} className="mb-2 text-xs font-bold uppercase tracking-widest">
          Stay in the loop
        </p>
        <h2 className="mb-2 text-2xl font-bold leading-tight text-white sm:text-3xl">
          New arrivals &amp; reading picks, by email
        </h2>
        <p className="mb-5 text-sm text-white/60">No spam. Just books worth reading.</p>
        {status === 'success' ? (
          <p className="font-semibold text-white">
            You&apos;re subscribed! Welcome to the community.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex max-w-lg shadow-2xl">
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="Your email address"
              required
              className="min-w-0 flex-1 px-4 py-3 text-sm text-charcoal placeholder:text-charcoal/40 focus:outline-none"
            />
            <button
              type="submit"
              style={{ backgroundColor: '#F07A22' }}
              className="shrink-0 whitespace-nowrap px-5 py-3 text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
            >
              Subscribe
            </button>
          </form>
        )}
      </div>
    </section>
  )
}
