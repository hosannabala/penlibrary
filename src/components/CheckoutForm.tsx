'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useCart } from '../context/CartContext'
import { useAuth } from '../context/AuthContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { supabase } from '../lib/supabase'
import { createPendingOrderAction } from '../app/actions/orders'
import {
  effectivePrice,
  parseDeliveryConfig,
  parseGiftWrappingFee,
  shippingFeeFor,
  DELIVERY_ZONE_LABELS,
  type DeliveryZone,
} from '../lib/pricing'



type Stage = 'form' | 'verifying' | 'complete'
type FieldErrors = Partial<Record<'name' | 'email' | 'phone' | 'street' | 'city' | 'state' | 'agreed' | 'password' | 'confirmPassword' | 'receiverName' | 'receiverPhone', string>>

const inputCls = (invalid?: string) =>
  `w-full min-w-0 px-4 py-3 border rounded-none text-sm bg-white focus:outline-none transition-colors ${
    invalid ? 'border-red-400 focus:border-red-500' : 'border-beige focus:border-terracotta'
  }`
const labelCls = 'block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5'

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
      {message}
    </p>
  )
}

function SectionHeading({ step, title, hint }: { step: number; title: string; hint?: string }) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-navy text-sm font-bold text-white rounded-none">
        {step}
      </span>
      <div className="min-w-0">
        <h2 className="text-sm font-bold uppercase tracking-widest text-navy">{title}</h2>
        {hint && <p className="mt-0.5 text-xs text-charcoal/50">{hint}</p>}
      </div>
    </div>
  )
}

export default function CheckoutForm() {
  const { items, total, clearCart } = useCart()
  const { user } = useAuth()
  const siteSettings = useSiteSettings()
  const PICKUP_ADDRESS = siteSettings.pickup_address
  const deliveryConfig = parseDeliveryConfig(siteSettings)
  const whatsappDigits = (siteSettings.phone || '').replace(/\D/g, '')
  // Hide the built-in placeholder number; only show a real Settings phone.
  const whatsappUrl = whatsappDigits.length >= 10 && whatsappDigits !== '2348000000000'
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent('Hello Pen Library, I need help with my checkout.')}`
    : ''

  const [stage, setStage] = useState<Stage>('form')
  const [orderRef, setOrderRef] = useState('')

  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [name, setName] = useState('')
  const [deliveryMethod, setDeliveryMethod] = useState<'delivery' | 'pickup'>('delivery')
  const [street, setStreet] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')

  const [deliveryZone, setDeliveryZone] = useState<DeliveryZone>('port_harcourt')

  const [isGift, setIsGift] = useState(false)
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [giftMessage, setGiftMessage] = useState('')
  const [giftWrapping, setGiftWrapping] = useState(false)

  const [createAccount, setCreateAccount] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})

  const clearFieldError = (field: keyof FieldErrors) =>
    setFieldErrors(prev => (prev[field] ? { ...prev, [field]: undefined } : prev))

  const fullAddress = [street, city, state ? `${state} State` : '', 'Nigeria'].filter(Boolean).join(', ')
  // Manual delivery fees set by admin in Settings; server reads the same
  // settings and recomputes — these figures preview that total.
  const FREE_DELIVERY_THRESHOLD = deliveryConfig.freeThreshold
  const freeDelivery = deliveryMethod === 'delivery' && shippingFeeFor(total, deliveryMethod, deliveryZone, deliveryConfig) === 0
  const shippingFee = shippingFeeFor(total, deliveryMethod, deliveryZone, deliveryConfig)
  // Wrapping fee set by the store in Settings; the server reads the same
  // setting and recomputes — this previews that total.
  const wrappingFee = parseGiftWrappingFee(siteSettings)
  const giftWrappingFee = isGift && giftWrapping ? wrappingFee : 0
  const finalTotal = total + shippingFee + giftWrappingFee

  // Load Paystack inline script once
  useEffect(() => {
    if (document.getElementById('paystack-script')) return
    const script = document.createElement('script')
    script.id = 'paystack-script'
    script.src = 'https://js.paystack.co/v1/inline.js'
    script.async = true
    document.body.appendChild(script)
  }, [])

  useEffect(() => {
    if (user?.email) setEmail(user.email)
    if (user?.displayName) setName(user.displayName)
  }, [user])

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    // Same validation rules and messages as before, now also shown inline
    // beside the field that needs attention.
    const errors: FieldErrors = {}
    if (!name) errors.name = 'Please enter your full name.'
    if (!email) errors.email = 'Please enter your email address.'
    if (!phone) errors.phone = 'Please enter your phone number.'
    if (deliveryMethod === 'delivery') {
      if (!street) errors.street = 'Please enter your street address.'
      if (!city) errors.city = 'Please enter your city.'
      if (!state) errors.state = 'Please select your state.'
    }
    if (isGift) {
      if (!receiverName.trim()) errors.receiverName = 'Please enter the name of the person receiving this gift.'
      if (!receiverPhone.trim()) errors.receiverPhone = 'Please enter a phone number for the person receiving this gift.'
    }
    if (!agreed) errors.agreed = 'Please agree to the Terms & Conditions to proceed.'
    if (createAccount && password !== confirmPassword) {
      errors.confirmPassword = 'Passwords do not match.'
    } else if (createAccount && password.length < 6) {
      errors.password = 'Password must be at least 6 characters.'
    }
    setFieldErrors(errors)

    if (!email || !name || !phone) {
      setError('Please fill in all required fields.')
      return
    }
    if (deliveryMethod === 'delivery' && (!street || !city || !state)) {
      setError(
        isGift
          ? 'Please enter the full delivery address for the person receiving this gift (street, city and state).'
          : 'Please enter your full shipping address (street, city and state).'
      )
      return
    }
    if (isGift && (!receiverName.trim() || !receiverPhone.trim())) {
      setError('Please add the name and phone number of the person receiving this gift.')
      return
    }
    if (!agreed) {
      setError('Please agree to the Terms & Conditions to proceed.')
      return
    }
    if (createAccount && password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }
    if (createAccount && password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    if (!(window as any).PaystackPop) {
      setError('Payment system is still loading. Please wait a moment and try again.')
      return
    }

    setLoading(true)

    try {
      const shippingAddress = deliveryMethod === 'delivery' ? fullAddress : PICKUP_ADDRESS

      // Create pending order in DB first. Only book ids + quantities are
      // sent; the server recomputes prices, shipping and total from the
      // catalogue and returns the amount to charge.
      let accessToken: string | null = null
      try {
        const { data: { session } } = await supabase.auth.getSession()
        accessToken = session?.access_token ?? null
      } catch { /* guest checkout */ }

      const { reference, total: serverTotal } = await createPendingOrderAction({
        accessToken,
        items: items.map(i => ({ bookId: i.book.id, quantity: i.quantity })),
        customerName: name,
        customerEmail: email,
        customerPhone: phone,
        deliveryMethod,
        shippingAddress,
        deliveryZone,
        isGift,
        giftReceiverName: isGift ? receiverName.trim() : undefined,
        giftReceiverPhone: isGift ? receiverPhone.trim() : undefined,
        giftMessage: isGift ? giftMessage.trim() : undefined,
        giftWrapping: isGift ? giftWrapping : undefined,
      })

      // Optional account creation — fire-and-forget
      if (createAccount && password && !user) {
        supabase.auth.signUp({ email, password }).catch(() => {})
      }

      // Open Paystack popup — callback must be a plain (non-async) function
      const handler = (window as any).PaystackPop.setup({
        key: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY,
        email,
        amount: Math.round(serverTotal * 100), // kobo, server-recomputed total
        ref: reference,
        currency: 'NGN',
        metadata: {
          custom_fields: [
            { display_name: 'Phone', variable_name: 'phone', value: phone },
            { display_name: 'Delivery Method', variable_name: 'delivery_method', value: deliveryMethod },
          ],
        },
        callback: (response: { reference: string }) => {
          setStage('verifying')
          fetch('/api/orders/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reference: response.reference }),
          })
            .then(res => res.json().then(data => ({ ok: res.ok, data })))
            .then(({ ok, data }) => {
              if (!ok) throw new Error(data.error || 'Verification failed')
              setOrderRef(reference)
              clearCart()
              setStage('complete')
            })
            .catch((err: any) => {
              setError(
                `Payment received but order update failed. Please contact us with your reference: ${reference}. Error: ${err.message}`
              )
              setStage('form')
              setLoading(false)
            })
        },
        onClose: () => {
          setLoading(false)
        },
      })

      handler.openIframe()
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.')
      setLoading(false)
    }
  }

  // ── Verifying screen ────────────────────────────────────────────────────────
  if (stage === 'verifying') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 text-center px-4">
        <svg className="animate-spin h-10 w-10 text-terracotta" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
          <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" className="opacity-75" />
        </svg>
        <p className="text-lg font-bold text-navy">Confirming your payment…</p>
        <p className="text-sm text-charcoal/50">Payment received. Please keep this page open while we confirm your order.</p>
      </div>
    )
  }

  // ── Order complete screen ────────────────────────────────────────────────────
  if (stage === 'complete') {
    return (
      <div className="max-w-lg mx-auto py-14 px-4 text-center">
        <div className="w-16 h-16 bg-green-100 rounded-none flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-navy mb-2">Order Confirmed!</h1>
        <p className="text-charcoal/60 text-sm mb-1">
          Your payment is confirmed and your order is being processed.
        </p>
        {isGift && (
          <p className="text-sm text-charcoal/60 mb-1">
            This is a gift{receiverName.trim() ? <> for {receiverName.trim()}</> : null}. We will hide the price{giftWrapping ? ' and wrap it' : ''}{giftMessage.trim() ? ' and include your message' : ''}.
          </p>
        )}
        <p className="text-xs text-charcoal/40 mb-6 break-all">
          Order / payment reference: <span className="font-mono font-bold text-charcoal">{orderRef}</span>
        </p>
        <div className="mb-6 border border-beige bg-offwhite p-4 text-left text-sm text-charcoal/70 rounded-none">
          <p className="mb-2 font-bold uppercase tracking-wide text-xs text-navy">What happens next</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>We confirm your order and prepare your books.</li>
            <li>We message you on WhatsApp to confirm delivery or pickup timing.</li>
            <li>Keep your reference above in case you need to reach us about this order.</li>
          </ol>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/dashboard"
            className="px-6 py-3 bg-terracotta text-white font-bold text-sm uppercase tracking-wide hover:bg-terracotta/90 transition-colors rounded-none text-center"
          >
            View Orders
          </Link>
          <Link
            href="/catalog"
            className="px-6 py-3 border border-navy text-navy font-bold text-sm uppercase tracking-wide hover:bg-navy hover:text-white transition-colors rounded-none text-center"
          >
            Continue Shopping
          </Link>
        </div>
        {!user && (
          <p className="mt-4 text-xs text-charcoal/50">
            Checked out as a guest? Save your reference number above to track your order.
          </p>
        )}
        {whatsappUrl && (
          <p className="mt-4 text-sm text-charcoal/60">
            Need help?{' '}
            <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold text-terracotta hover:underline">
              Message us on WhatsApp
            </a>
          </p>
        )}
      </div>
    )
  }

  // ── Checkout form ────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto py-8 sm:py-10 px-4">
      {/* Breadcrumb */}
      <div className="flex items-center justify-center sm:justify-start gap-2 text-[11px] font-semibold uppercase tracking-wider mb-6 overflow-x-auto whitespace-nowrap pb-1">
        <Link href="/cart" className="text-charcoal/50 hover:text-terracotta transition-colors shrink-0">Cart</Link>
        <span className="text-charcoal/30 shrink-0">›</span>
        <span className="text-terracotta shrink-0">Checkout</span>
        <span className="text-charcoal/30 shrink-0">›</span>
        <span className="text-charcoal/40 shrink-0">Complete</span>
      </div>

      <h1 className="font-display text-3xl font-bold text-navy mb-2 text-center sm:text-left">Checkout</h1>
      {!user && (
        <p className="text-sm text-charcoal/60 mb-6">
          You do not need an account. You can check out as a guest, or create one if you want.
        </p>
      )}
      {user && <div className="mb-6" />}

      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-5 lg:gap-10">
        {/* Order summary — first on mobile, sticky sidebar on desktop */}
        <div className="order-first lg:order-last lg:col-span-2">
          <div className="border border-beige rounded-none p-5 sm:p-6 lg:sticky lg:top-24">
            <h2 className="text-sm font-bold uppercase tracking-widest text-navy mb-5">Order Summary</h2>

            <div className="space-y-3 mb-5">
              {items.map(item => {
                const price = effectivePrice(item.book)
                return (
                  <div key={item.book.id} className="flex justify-between items-start gap-3 text-sm">
                    <span className="text-charcoal/70 line-clamp-2 flex-1 min-w-0 leading-snug">
                      {item.book.title}
                      <span className="text-charcoal/40"> ×{item.quantity}</span>
                    </span>
                    <span className="font-semibold text-charcoal shrink-0">
                      ₦{(price * item.quantity).toLocaleString()}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="border-t border-beige pt-4 space-y-2">
              <div className="flex justify-between gap-3 text-sm text-charcoal/60">
                <span>Subtotal</span>
                <span className="shrink-0">₦{total.toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-3 text-sm text-charcoal/60">
                <span className="min-w-0">
                  {deliveryMethod === 'pickup' ? 'Pickup' : `Delivery to ${DELIVERY_ZONE_LABELS[deliveryZone]}`}
                </span>
                <span className="shrink-0 text-right">
                  {deliveryMethod === 'pickup'
                    ? 'Free (Pickup)'
                    : freeDelivery
                      ? `Free (orders ₦${FREE_DELIVERY_THRESHOLD.toLocaleString()}+)`
                      : `₦${shippingFee.toLocaleString()}`}
                </span>
              </div>
              {isGift && giftWrapping && (
                <div className="flex justify-between gap-3 text-sm text-charcoal/60">
                  <span>Gift wrapping</span>
                  <span className="shrink-0">{giftWrappingFee > 0 ? `₦${giftWrappingFee.toLocaleString()}` : 'Free'}</span>
                </div>
              )}
              {isGift && (
                <p className="text-xs leading-relaxed text-charcoal/50">
                  This is a gift, so we will hide the price
                  {receiverName.trim() ? <> for {receiverName.trim()}</> : null}.
                </p>
              )}
              {deliveryMethod === 'delivery' && !freeDelivery && FREE_DELIVERY_THRESHOLD > 0 && total > 0 && (
                <p className="text-xs text-charcoal/50">
                  Add ₦{(FREE_DELIVERY_THRESHOLD - total).toLocaleString()} more for free delivery.
                </p>
              )}
            </div>

            <div className="border-t border-beige mt-3 pt-4 flex justify-between gap-3 font-bold text-base">
              <span className="text-navy">Total</span>
              <span className="text-terracotta text-lg shrink-0">₦{finalTotal.toLocaleString()}</span>
            </div>

            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-charcoal/50">
              <svg className="mt-0.5 h-4 w-4 shrink-0 text-navy" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
              <span>Secure payment by Paystack. Your card details are encrypted and never stored by us.</span>
            </p>
            <p className="mt-3 text-xs text-charcoal/50">
              <Link href={'/delivery-returns' as any} className="font-semibold text-terracotta hover:underline">
                Delivery &amp; Returns
              </Link>{' '}
              . You will find fees, pickup details and what to do if a book arrives damaged.
            </p>
          </div>
        </div>

        {/* Checkout form */}
        <form onSubmit={handlePay} noValidate className="lg:col-span-3 space-y-8 min-w-0">

          {/* 1 — Contact */}
          <section className="border border-beige rounded-none p-5 sm:p-6">
            <SectionHeading step={1} title="Your Details" hint="Your details, for your receipt and delivery updates." />
            <div className="space-y-3">
              <div>
                <label htmlFor="checkout-name" className={labelCls}>Full Name *</label>
                <input
                  id="checkout-name"
                  required type="text" value={name} autoComplete="name"
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'checkout-name-error' : undefined}
                  onChange={e => { setName(e.target.value); clearFieldError('name') }}
                  className={inputCls(fieldErrors.name)}
                  placeholder="John Doe"
                />
                <FieldError id="checkout-name-error" message={fieldErrors.name} />
              </div>
              <div>
                <label htmlFor="checkout-email" className={labelCls}>Email Address *</label>
                <input
                  id="checkout-email"
                  required type="email" value={email} autoComplete="email"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'checkout-email-error' : undefined}
                  onChange={e => { setEmail(e.target.value); clearFieldError('email') }}
                  className={inputCls(fieldErrors.email)}
                  placeholder="your@email.com"
                />
                <FieldError id="checkout-email-error" message={fieldErrors.email} />
              </div>
              <div>
                <label htmlFor="checkout-phone" className={labelCls}>Phone Number (WhatsApp) *</label>
                <input
                  id="checkout-phone"
                  required type="tel" value={phone} autoComplete="tel"
                  aria-invalid={Boolean(fieldErrors.phone)}
                  aria-describedby={fieldErrors.phone ? 'checkout-phone-error' : undefined}
                  onChange={e => { setPhone(e.target.value); clearFieldError('phone') }}
                  className={inputCls(fieldErrors.phone)}
                  placeholder="+234 800 000 0000"
                />
                <FieldError id="checkout-phone-error" message={fieldErrors.phone} />
              </div>
            </div>
          </section>

          {/* 2 — Gift */}
          <section className="border border-beige rounded-none p-5 sm:p-6">
            <SectionHeading step={2} title="Gift" hint="Sending these books to someone else? We will hide the price." />
            <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border border-beige bg-offwhite px-4 py-3">
              <span className="text-sm font-semibold text-charcoal">This is a gift</span>
              <input
                type="checkbox"
                role="switch"
                aria-checked={isGift}
                checked={isGift}
                onChange={e => setIsGift(e.target.checked)}
                className="h-5 w-5 shrink-0 accent-terracotta"
              />
            </label>

            {isGift && (
              <div className="mt-4 space-y-3">
                <div>
                  <label htmlFor="checkout-receiver-name" className={labelCls}>Receiver&apos;s Full Name *</label>
                  <input
                    id="checkout-receiver-name"
                    type="text" value={receiverName} autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.receiverName)}
                    aria-describedby={fieldErrors.receiverName ? 'checkout-receiver-name-error' : undefined}
                    onChange={e => { setReceiverName(e.target.value); clearFieldError('receiverName') }}
                    className={inputCls(fieldErrors.receiverName)}
                    placeholder="Who is receiving this gift?"
                  />
                  <FieldError id="checkout-receiver-name-error" message={fieldErrors.receiverName} />
                </div>
                <div>
                  <label htmlFor="checkout-receiver-phone" className={labelCls}>Receiver&apos;s Phone Number (WhatsApp) *</label>
                  <input
                    id="checkout-receiver-phone"
                    type="tel" value={receiverPhone} autoComplete="off"
                    aria-invalid={Boolean(fieldErrors.receiverPhone)}
                    aria-describedby={fieldErrors.receiverPhone ? 'checkout-receiver-phone-error' : undefined}
                    onChange={e => { setReceiverPhone(e.target.value); clearFieldError('receiverPhone') }}
                    className={inputCls(fieldErrors.receiverPhone)}
                    placeholder="+234 800 000 0000"
                  />
                  <FieldError id="checkout-receiver-phone-error" message={fieldErrors.receiverPhone} />
                  <p className="mt-1.5 text-xs text-charcoal/50">
                    Only used to arrange delivery of this gift.
                  </p>
                </div>
                <div>
                  <label htmlFor="checkout-gift-message" className={labelCls}>Gift Message (optional)</label>
                  <textarea
                    id="checkout-gift-message"
                    value={giftMessage} maxLength={500} rows={3}
                    onChange={e => setGiftMessage(e.target.value)}
                    className={inputCls()}
                    placeholder="Write a short note to go with the books…"
                  />
                  <p className="mt-1.5 text-xs text-charcoal/50">
                    We include your message with the books and hide the price.
                  </p>
                </div>
                <label className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border border-beige px-4 py-3">
                  <span className="text-sm text-charcoal">
                    <span className="font-semibold">Wrap this gift</span>
                    <span className="block text-xs text-charcoal/50">
                      {wrappingFee > 0 ? `Gift wrapping is ₦${wrappingFee.toLocaleString()}.` : 'Gift wrapping is free.'}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={giftWrapping}
                    onChange={e => setGiftWrapping(e.target.checked)}
                    className="h-5 w-5 shrink-0 accent-terracotta"
                  />
                </label>
              </div>
            )}
          </section>

          {/* 3 — Delivery */}
          <section className="border border-beige rounded-none p-5 sm:p-6">
            <SectionHeading
              step={3}
              title="Delivery"
              hint={isGift ? 'Deliver to the receiver, or choose free pickup.' : 'Choose delivery to your address, or free pickup.'}
            />
            <div className="grid grid-cols-2 gap-1 p-1 bg-offwhite border border-beige rounded-none" role="group" aria-label="Delivery method">
              {(['delivery', 'pickup'] as const).map(method => (
                <button
                  key={method} type="button"
                  aria-pressed={deliveryMethod === method}
                  onClick={() => setDeliveryMethod(method)}
                  className={`min-h-[48px] px-2 py-3 text-sm font-bold uppercase tracking-wide transition-all rounded-none ${
                    deliveryMethod === method ? 'bg-terracotta text-white shadow-sm' : 'text-charcoal/60 hover:text-charcoal'
                  }`}
                >
                  {method === 'delivery' ? 'Delivery' : 'Free Pickup'}
                </button>
              ))}
            </div>

            {deliveryMethod === 'delivery' ? (
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-charcoal/60 uppercase tracking-wide">Delivery zone</p>
                {(['port_harcourt', 'nationwide'] as const).map(zone => {
                  const fee = shippingFeeFor(total, 'delivery', zone, deliveryConfig)
                  return (
                    <label
                      key={zone}
                      className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 border p-3 transition-colors rounded-none ${
                        deliveryZone === zone ? 'border-terracotta bg-terracotta/5' : 'border-beige hover:border-terracotta/50'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <input type="radio" name="deliveryZone" checked={deliveryZone === zone} onChange={() => setDeliveryZone(zone)} className="shrink-0 accent-terracotta" />
                        <span className="text-sm font-semibold text-charcoal">{DELIVERY_ZONE_LABELS[zone]}</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-terracotta">{fee === 0 ? 'Free' : `₦${fee.toLocaleString()}`}</span>
                    </label>
                  )
                })}
                <p className="text-xs text-charcoal/50 px-1 leading-relaxed">
                  {FREE_DELIVERY_THRESHOLD > 0 ? `Delivery is free on orders of ₦${FREE_DELIVERY_THRESHOLD.toLocaleString()} or more. ` : ''}We will confirm delivery timing on WhatsApp after payment.
                </p>
              </div>
            ) : (
              <div className="mt-4 p-4 bg-beige/30 border border-beige rounded-none text-sm">
                <p className="font-semibold mb-1 text-navy">Pickup location. It is free</p>
                <p className="text-charcoal/70 break-words">{PICKUP_ADDRESS}</p>
                <p className="mt-2 text-xs text-charcoal/50">We will message you on WhatsApp when your order is ready. Bring your order confirmation when picking up.</p>
                {isGift && (
                  <p className="mt-2 text-xs text-charcoal/50">
                    This is a gift{receiverName.trim() ? <> for {receiverName.trim()}</> : null}, so we will hide the price{giftWrapping ? ' and wrap it for you' : ''}.
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 4 — Address */}
          <section className="border border-beige rounded-none p-5 sm:p-6">
            <SectionHeading
              step={4}
              title={isGift && deliveryMethod === 'delivery' ? "Receiver's Address" : 'Address'}
              hint={
                deliveryMethod === 'delivery'
                  ? isGift
                    ? `Where should we deliver this gift${receiverName.trim() ? ` to ${receiverName.trim()}` : ''}? This is the receiver's address, not yours.`
                    : 'Where should we deliver your books?'
                  : 'Not needed for pickup.'
              }
            />
            {deliveryMethod === 'delivery' ? (
              <div className="space-y-3">
                <div>
                  <label htmlFor="checkout-street" className={labelCls}>{isGift ? "Receiver's Street Address *" : 'Street Address *'}</label>
                  <input
                    id="checkout-street"
                    required type="text" value={street} autoComplete="street-address"
                    aria-invalid={Boolean(fieldErrors.street)}
                    aria-describedby={fieldErrors.street ? 'checkout-street-error' : undefined}
                    onChange={e => { setStreet(e.target.value); clearFieldError('street') }}
                    className={inputCls(fieldErrors.street)}
                    placeholder="e.g. 12 Aba Road, GRA Phase 2"
                  />
                  <FieldError id="checkout-street-error" message={fieldErrors.street} />
                </div>
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                  <div className="min-w-0">
                    <label htmlFor="checkout-city" className={labelCls}>City *</label>
                    <input
                      id="checkout-city"
                      required type="text" value={city} autoComplete="address-level2"
                      aria-invalid={Boolean(fieldErrors.city)}
                      aria-describedby={fieldErrors.city ? 'checkout-city-error' : undefined}
                      onChange={e => { setCity(e.target.value); clearFieldError('city') }}
                      className={inputCls(fieldErrors.city)}
                      placeholder="e.g. Port Harcourt"
                    />
                    <FieldError id="checkout-city-error" message={fieldErrors.city} />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="checkout-state" className={labelCls}>State *</label>
                    <select
                      id="checkout-state"
                      required value={state} autoComplete="address-level1"
                      aria-invalid={Boolean(fieldErrors.state)}
                      aria-describedby={fieldErrors.state ? 'checkout-state-error' : undefined}
                      onChange={e => { setState(e.target.value); clearFieldError('state') }}
                      className={inputCls(fieldErrors.state)}
                    >
                      <option value="">Select state</option>
                      {['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <FieldError id="checkout-state-error" message={fieldErrors.state} />
                  </div>
                </div>
                {fullAddress && (street || city || state) && (
                  <p className="text-xs text-charcoal/50 px-1 break-words">{isGift ? `Delivering this gift to ${receiverName.trim() || 'the receiver'} at: ` : 'Shipping to: '}<span className="font-medium text-charcoal">{fullAddress}</span></p>
                )}
              </div>
            ) : (
              <p className="text-sm text-charcoal/60">
                You do not need a delivery address. You will pick up from{' '}
                <span className="font-medium text-charcoal">{PICKUP_ADDRESS}</span>.
              </p>
            )}
          </section>

          {/* Optional account creation */}
          {!user && (
            <div className="border border-beige rounded-none p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox" checked={createAccount}
                  onChange={e => setCreateAccount(e.target.checked)}
                  className="mt-0.5 shrink-0 accent-terracotta"
                />
                <span className="text-sm text-charcoal/70">
                  <span className="font-semibold text-charcoal">Save my details for faster checkout next time</span>
                  <br />
                  <span className="text-xs">Optional. Creates a free account with your email address. You can also check out as a guest.</span>
                </span>
              </label>
              {createAccount && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="checkout-password" className={labelCls}>Password *</label>
                    <input
                      id="checkout-password"
                      type="password" value={password} minLength={6} autoComplete="new-password"
                      aria-invalid={Boolean(fieldErrors.password)}
                      aria-describedby={fieldErrors.password ? 'checkout-password-error' : undefined}
                      onChange={e => { setPassword(e.target.value); clearFieldError('password') }}
                      className={inputCls(fieldErrors.password)}
                      placeholder="Minimum 6 characters"
                    />
                    <FieldError id="checkout-password-error" message={fieldErrors.password} />
                  </div>
                  <div>
                    <label htmlFor="checkout-confirm-password" className={labelCls}>Confirm Password *</label>
                    <input
                      id="checkout-confirm-password"
                      type="password" value={confirmPassword} autoComplete="new-password"
                      aria-invalid={Boolean(fieldErrors.confirmPassword)}
                      aria-describedby={fieldErrors.confirmPassword ? 'checkout-confirm-password-error' : undefined}
                      onChange={e => { setConfirmPassword(e.target.value); clearFieldError('confirmPassword') }}
                      className={inputCls(fieldErrors.confirmPassword)}
                      placeholder="Repeat password"
                    />
                    <FieldError id="checkout-confirm-password-error" message={fieldErrors.confirmPassword} />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Terms */}
          <div>
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox" checked={agreed}
                aria-invalid={Boolean(fieldErrors.agreed)}
                aria-describedby={fieldErrors.agreed ? 'checkout-agreed-error' : undefined}
                onChange={e => { setAgreed(e.target.checked); clearFieldError('agreed') }}
                className="mt-0.5 shrink-0 accent-terracotta"
              />
              <span className="text-sm text-charcoal/70">
                I agree to the{' '}
                <Link href={'/terms' as any} className="text-terracotta hover:underline">Terms & Conditions</Link>
                {' '}and{' '}
                <Link href={'/privacy' as any} className="text-terracotta hover:underline">Privacy Policy</Link>.
              </span>
            </label>
            <FieldError id="checkout-agreed-error" message={fieldErrors.agreed} />
          </div>

          {error && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-600 rounded-none text-sm break-words">
              {error}
            </div>
          )}

          <button
            type="submit" disabled={loading}
            className="w-full min-h-[52px] py-4 bg-terracotta text-white font-bold uppercase tracking-widest text-sm hover:bg-terracotta/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-soft rounded-none"
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
                  <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" className="opacity-75" />
                </svg>
                Opening payment…
              </span>
            ) : (
              `Pay ₦${finalTotal.toLocaleString()}`
            )}
          </button>

          <p className="text-xs text-center text-charcoal/50 leading-relaxed">
            Secure payment by Paystack · Your payment details are encrypted and never stored by us.
          </p>

          {whatsappUrl && (
            <p className="text-sm text-center text-charcoal/60">
              Stuck or unsure about delivery?{' '}
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className="font-semibold text-terracotta hover:underline">
                Ask us on WhatsApp
              </a>{' '}
              before you pay.
            </p>
          )}
        </form>
      </div>
    </div>
  )
}
