'use client'
import dynamic from 'next/dynamic'

const CheckoutForm = dynamic(() => import('../../components/CheckoutForm'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <svg className="h-10 w-10 animate-spin text-terracotta" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
        <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" className="opacity-75" />
      </svg>
      <p className="text-sm font-semibold text-navy">Loading checkout…</p>
      <p className="text-xs text-charcoal/50">You do not need an account. You can check out as a guest.</p>
    </div>
  ),
})

export default function CheckoutPage() {
  return <CheckoutForm />
}
