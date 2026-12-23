'use client'
import { useEffect, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { useCart } from '../../../context/CartContext'
import { useAuth } from '../../../context/AuthContext'
import { useSiteSettings } from '../../../context/SiteSettingsContext'

type Step = 'verifying' | 'complete' | 'error'

function CallbackHandler() {
  const searchParams = useSearchParams()
  const { clearCart } = useCart()
  const { user } = useAuth()
  const siteSettings = useSiteSettings()
  const whatsappDigits = (siteSettings.phone || '').replace(/\D/g, '')
  const [step, setStep] = useState<Step>('verifying')
  const [error, setError] = useState('')
  const [orderRef, setOrderRef] = useState('')

  useEffect(() => {
    const reference = searchParams.get('orderReference')
    if (!reference) {
      setError('No order reference found. If you completed payment, contact support.')
      setStep('error')
      return
    }
    setOrderRef(reference)

    fetch('/api/orders/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference }),
    })
      .then(res => res.json())
      .then(data => {
        if (data.success || data.message?.includes('confirmed')) {
          clearCart()
          setStep('complete')
        } else {
          throw new Error(data.error || 'Verification failed')
        }
      })
      .catch(err => {
        setError(
          (err.message ?? 'Payment received but verification failed.') +
          ` Save your reference: ${reference}`,
        )
        setStep('error')
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const whatsappUrl = whatsappDigits.length >= 10 && whatsappDigits !== '2348000000000'
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        orderRef
          ? `Hello Pen Library, I need help with my order. Reference: ${orderRef}`
          : 'Hello Pen Library, I need help with my order.',
      )}`
    : ''

  const actionButtons = (
    <div className="flex flex-col sm:flex-row gap-3 justify-center">
      <Link
        href="/dashboard"
        className="px-6 py-3 bg-terracotta text-white font-bold uppercase tracking-wide text-sm hover:bg-terracotta/90 transition-colors rounded-none text-center"
      >
        View Orders
      </Link>
      <Link
        href="/catalog"
        className="px-6 py-3 border border-navy text-navy font-bold uppercase tracking-wide text-sm hover:bg-navy hover:text-white transition-colors rounded-none text-center"
      >
        Continue Shopping
      </Link>
    </div>
  )

  const whatsappHelp = whatsappUrl ? (
    <p className="mt-6 text-sm text-charcoal/60">
      Need help with this order?{' '}
      <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold text-terracotta hover:underline">
        Message us on WhatsApp
      </a>
      {orderRef ? ' and share your reference.' : '.'}
    </p>
  ) : null

  // ── Pending: verifying payment ──────────────────────────────────────────────
  if (step === 'verifying') {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="animate-spin h-14 w-14 border-4 border-beige border-t-terracotta mx-auto mb-6 rounded-none" aria-hidden="true" />
        <p className="text-xs font-bold uppercase tracking-widest text-terracotta mb-2">Payment pending</p>
        <h2 className="text-2xl font-bold text-navy mb-2">Confirming your order…</h2>
        <p className="text-charcoal/60 text-sm">
          We are verifying your payment. Please don&apos;t close this page.
        </p>
        {orderRef && (
          <p className="mt-4 text-xs text-charcoal/40 break-all">
            Order / payment reference: <span className="font-mono font-bold text-charcoal">{orderRef}</span>
          </p>
        )}
      </div>
    )
  }

  // ── Failure: verification did not confirm ───────────────────────────────────
  if (step === 'error') {
    return (
      <div className="max-w-lg mx-auto py-16 px-4 text-center">
        <div className="w-20 h-20 bg-red-100 rounded-none flex items-center justify-center mx-auto mb-6">
          <svg className="w-10 h-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-red-500 mb-2">Not confirmed yet</p>
        <h2 className="text-2xl font-bold text-navy mb-3">We could not confirm this payment</h2>
        <p className="text-sm text-charcoal/60 mb-4 break-words">{error}</p>
        {orderRef && (
          <p className="text-xs text-charcoal/40 mb-6 break-all">
            Order / payment reference: <span className="font-mono font-bold text-charcoal">{orderRef}</span>
          </p>
        )}
        <div className="mb-6 border border-beige bg-offwhite p-4 text-left text-sm text-charcoal/70 rounded-none">
          <p className="mb-2 font-bold uppercase tracking-wide text-xs text-navy">What to do next</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Do not pay again for the same order until we check it.</li>
            <li>Message us on WhatsApp with your reference so we can confirm the payment.</li>
            <li>If payment went through, we will confirm your order and arrange delivery or pickup.</li>
          </ol>
        </div>
        {actionButtons}
        {whatsappHelp}
      </div>
    )
  }

  // ── Success ─────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-lg mx-auto py-14 px-4 text-center">
      <div className="flex items-center justify-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-semibold uppercase tracking-wider mb-10 overflow-x-auto whitespace-nowrap pb-1">
        <span className="text-charcoal/40 shrink-0">Shopping Cart</span>
        <span className="text-charcoal/25 shrink-0">›</span>
        <span className="text-charcoal/40 shrink-0">Checkout Details</span>
        <span className="text-charcoal/25 shrink-0">›</span>
        <span className="text-terracotta shrink-0">Order Complete</span>
      </div>

      <div className="w-20 h-20 bg-green-100 rounded-none flex items-center justify-center mx-auto mb-6">
        <svg className="w-10 h-10 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <p className="text-xs font-bold uppercase tracking-widest text-green-600 mb-2">Payment successful</p>
      <h2 className="text-3xl font-bold text-navy mb-3">Order Confirmed!</h2>
      <p className="text-charcoal/60 mb-2">Thank you for your purchase. Your payment is confirmed.</p>
      <p className="text-sm text-charcoal/50 mb-8 break-all">
        Order / payment reference: <span className="font-mono font-semibold text-charcoal">{orderRef}</span>
      </p>

      <div className="mb-8 border border-beige bg-offwhite p-4 text-left text-sm text-charcoal/70 rounded-none">
        <p className="mb-2 font-bold uppercase tracking-wide text-xs text-navy">What happens next</p>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>We confirm your order and prepare your books.</li>
          <li>We message you on WhatsApp to confirm dispatch, delivery or pickup timing.</li>
          <li>Delivery timing depends on your location — we will confirm the estimate with you on WhatsApp.</li>
        </ol>
      </div>

      {actionButtons}

      {!user && (
        <p className="mt-4 text-xs text-charcoal/50">
          Checked out as a guest? Save your reference number above to track your order.
        </p>
      )}
      {whatsappHelp}
    </div>
  )
}

export default function CheckoutCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 text-center">
          <div className="animate-spin h-12 w-12 border-4 border-beige border-t-terracotta rounded-none" aria-hidden="true" />
          <p className="text-sm font-semibold text-navy">Loading your order confirmation…</p>
        </div>
      }
    >
      <CallbackHandler />
    </Suspense>
  )
}
