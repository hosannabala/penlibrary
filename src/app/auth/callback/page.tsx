'use client'

import { useEffect, useRef, useState, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'

function LoadingState() {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 text-left" role="status" aria-busy="true">
      <div className="h-1 w-12" style={{ backgroundColor: '#F07A22' }} />
      <h1 className="mt-5 text-2xl font-bold text-charcoal">Signing you in…</h1>
      <p className="mt-2 text-sm leading-relaxed text-charcoal/60">
        Sign in to track orders and save wishlist. This should only take a moment.
      </p>
      <div className="mt-8 space-y-3" aria-hidden="true">
        <div className="h-4 w-3/4 animate-pulse bg-[#F0F0F0]" />
        <div className="h-4 w-1/2 animate-pulse bg-[#F0F0F0]" />
        <div className="h-11 w-full animate-pulse bg-[#F0F0F0]" />
      </div>
    </div>
  )
}

function CallbackHandler() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const started = useRef(false)

  useEffect(() => {
    if (started.current && attempt === 0) return
    started.current = true
    const code = searchParams.get('code')
    const rawNext = searchParams.get('next') ?? '/'
    const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/'
    setFailed(false)
    let cancelled = false
    const go = () => { if (!cancelled) router.replace(next as any) }
    const hasSession = async () => {
      const { data } = await supabase.auth.getSession()
      return Boolean(data.session)
    }
    ;(async () => {
      try {
        // Supabase may already have exchanged the code. If a session exists, go straight in.
        if (await hasSession()) return go()
        if (!code) {
          // Give the client a brief moment to finish, then check once more before showing help.
          await new Promise(r => setTimeout(r, 600))
          if (await hasSession()) return go()
          if (!cancelled) setFailed(true)
          return
        }
        const result = await supabase.auth.exchangeCodeForSession(code)
        if (!result?.error) return go()
        // A second exchange attempt can fail with bad_oauth_state even though sign in worked.
        if (await hasSession()) return go()
        await new Promise(r => setTimeout(r, 600))
        if (await hasSession()) return go()
        if (!cancelled) setFailed(true)
      } catch {
        if (await hasSession().catch(() => false)) return go()
        if (!cancelled) setFailed(true)
      }
    })()
    return () => { cancelled = true }
  }, [router, searchParams, attempt])

  if (!failed) return <LoadingState />

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 text-left">
      <div className="h-1 w-12" style={{ backgroundColor: '#F07A22' }} />
      <h1 className="mt-5 text-2xl font-bold text-charcoal">We couldn&apos;t sign you in</h1>
      <p className="mt-2 text-sm leading-relaxed text-charcoal/60" role="alert">
        The sign in link may have expired or already been used. Try again, or head home and
        start sign-in from there.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-charcoal/60">
        Sign in to track orders and save wishlist. You can also check out as a guest, no
        account needed.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <button
          type="button"
          onClick={() => { started.current = false; setAttempt(a => a + 1) }}
          className="rounded-none px-6 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: '#F07A22' }}
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-none border border-[#EBEBEB] px-6 py-3 text-center text-[11px] font-bold uppercase tracking-widest text-charcoal transition-colors hover:border-[#1E3777] hover:text-[#1E3777]"
        >
          Go home
        </Link>
      </div>
    </div>
  )
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CallbackHandler />
    </Suspense>
  )
}
