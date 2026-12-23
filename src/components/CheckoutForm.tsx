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
  shippingFeeFor,
  DELIVERY_ZONE_LABELS,
  type DeliveryZone,
} from '../lib/pricing'



type Stage = 'form' | 'verifying' | 'complete'

export default function CheckoutForm() {
  const { items, total, clearCart } = useCart()
  const { user } = useAuth()
  const siteSettings = useSiteSettings()
  const PICKUP_ADDRESS = siteSettings.pickup_address
  const deliveryConfig = parseDeliveryConfig(siteSettings)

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

  const [createAccount, setCreateAccount] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [agreed, setAgreed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const fullAddress = [street, city, state ? `${state} State` : '', 'Nigeria'].filter(Boolean).join(', ')
  // Manual delivery fees set by admin in Settings; server reads the same
  // settings and recomputes — these figures preview that total.
  const FREE_DELIVERY_THRESHOLD = deliveryConfig.freeThreshold
  const freeDelivery = deliveryMethod === 'delivery' && shippingFeeFor(total, deliveryMethod, deliveryZone, deliveryConfig) === 0
  const shippingFee = shippingFeeFor(total, deliveryMethod, deliveryZone, deliveryConfig)
  const finalTotal = total + shippingFee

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

    if (!email || !name || !phone) {
      setError('Please fill in all required fields.')
      return
    }
    if (deliveryMethod === 'delivery' && (!street || !city || !state)) {
      setError('Please enter your full shipping address (street, city and state).')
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
        <p className="text-lg font-bold text-charcoal">Confirming your payment…</p>
        <p className="text-sm text-charcoal/50">Please do not close this page.</p>
      </div>
    )
  }

  // ── Order complete screen ────────────────────────────────────────────────────
  if (stage === 'complete') {
    return (
      <div className="max-w-lg mx-auto py-20 px-4 text-center">
        <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
          <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold text-charcoal mb-2">Order Confirmed!</h1>
        <p className="text-charcoal/60 text-sm mb-1">
          Your order has been placed and is being processed.
        </p>
        <p className="text-xs text-charcoal/40 mb-6">
          Reference: <span className="font-mono font-bold text-charcoal">{orderRef}</span>
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          {user ? (
            <Link
              href="/dashboard"
              className="px-6 py-3 bg-terracotta text-white font-bold text-sm uppercase tracking-wide hover:bg-terracotta/90 transition-colors"
            >
              View My Orders
            </Link>
          ) : (
            <p className="text-xs text-charcoal/50 px-4">
              Save your reference number above to track your order.
            </p>
          )}
          <Link
            href="/catalog"
            className="px-6 py-3 border border-beige text-charcoal font-bold text-sm uppercase tracking-wide hover:bg-offwhite transition-colors"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    )
  }

  // ── Checkout form ────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto py-10 px-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider mb-10 overflow-x-auto whitespace-nowrap pb-1">
        <Link href="/cart" className="text-charcoal/50 hover:text-terracotta transition-colors shrink-0">Cart</Link>
        <span className="text-charcoal/30 shrink-0">›</span>
        <span className="text-terracotta shrink-0">Checkout</span>
        <span className="text-charcoal/30 shrink-0">›</span>
        <span className="text-charcoal/40 shrink-0">Complete</span>
      </div>

      <div className="grid lg:grid-cols-5 gap-10">
        {/* Left — Billing Form */}
        <form onSubmit={handlePay} className="lg:col-span-3 space-y-6">

          {/* Contact */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-4">Contact Information</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Email Address *</label>
                <input
                  required type="email" value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                  placeholder="your@email.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Phone Number *</label>
                <input
                  required type="tel" value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                  placeholder="+234 800 000 0000"
                />
              </div>
            </div>
          </div>

          {/* Delivery method */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-4">Delivery Method</h2>
            <div className="flex gap-1 p-1 bg-offwhite border border-beige rounded-none">
              {(['delivery', 'pickup'] as const).map(method => (
                <button
                  key={method} type="button"
                  onClick={() => setDeliveryMethod(method)}
                  className={`flex-1 py-3.5 text-sm font-bold uppercase tracking-wide transition-all ${
                    deliveryMethod === method ? 'bg-terracotta text-white shadow-sm' : 'text-charcoal/60 hover:text-charcoal'
                  }`}
                >
                  {method === 'delivery' ? '🚚 Delivery' : '🏪 Free Pickup'}
                </button>
              ))}
            </div>
          </div>

          {/* Address */}
          <div>
            <h2 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-4">
              {deliveryMethod === 'delivery' ? 'Shipping Address' : 'Pickup Location'}
            </h2>
            {deliveryMethod === 'delivery' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Full Name *</label>
                  <input
                    required type="text" value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                    placeholder="John Doe"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Street Address *</label>
                  <input
                    required type="text" value={street}
                    onChange={e => setStreet(e.target.value)}
                    className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                    placeholder="e.g. 12 Aba Road, GRA Phase 2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">City *</label>
                    <input
                      required type="text" value={city}
                      onChange={e => setCity(e.target.value)}
                      className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                      placeholder="e.g. Port Harcourt"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">State *</label>
                    <select
                      required value={state}
                      onChange={e => setState(e.target.value)}
                      className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors bg-white"
                    >
                      <option value="">Select state</option>
                      {['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'].map(s => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {fullAddress && (
                  <p className="text-xs text-charcoal/50 px-1">Shipping to: <span className="font-medium text-charcoal">{fullAddress}</span></p>
                )}

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-charcoal/60 uppercase tracking-wide">Delivery zone</p>
                  {(['port_harcourt', 'nationwide'] as const).map(zone => {
                    const fee = shippingFeeFor(total, 'delivery', zone, deliveryConfig)
                    return (
                      <label
                        key={zone}
                        className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border p-3 transition-colors ${
                          deliveryZone === zone ? 'border-terracotta bg-terracotta/5' : 'border-beige hover:border-terracotta/50'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          <input type="radio" name="deliveryZone" checked={deliveryZone === zone} onChange={() => setDeliveryZone(zone)} className="accent-terracotta" />
                          <span className="text-sm font-semibold text-charcoal">{DELIVERY_ZONE_LABELS[zone]}</span>
                        </span>
                        <span className="text-sm font-bold text-terracotta">{fee === 0 ? 'Free' : `₦${fee.toLocaleString()}`}</span>
                      </label>
                    )
                  })}
                  <p className="text-xs text-charcoal/50 px-1">
                    {FREE_DELIVERY_THRESHOLD > 0 ? `Delivery is free on orders of ₦${FREE_DELIVERY_THRESHOLD.toLocaleString()} or more. ` : ''}We will confirm delivery timing on WhatsApp after payment.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Full Name *</label>
                  <input
                    required type="text" value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                    placeholder="John Doe"
                  />
                </div>
                <div className="p-4 bg-beige/30 border border-beige rounded-none text-sm">
                  <p className="font-semibold mb-1 text-charcoal">Pickup Location</p>
                  <p className="text-charcoal/70">{PICKUP_ADDRESS}</p>
                  <p className="mt-2 text-xs text-charcoal/50">Bring your order confirmation when picking up.</p>
                </div>
              </div>
            )}
          </div>

          {/* Optional account creation */}
          {!user && (
            <div className="border border-beige rounded-none p-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox" checked={createAccount}
                  onChange={e => setCreateAccount(e.target.checked)}
                  className="mt-0.5 accent-terracotta"
                />
                <span className="text-sm text-charcoal/70">
                  <span className="font-semibold text-charcoal">Save my details for faster checkout next time</span>
                  <br />
                  <span className="text-xs">Creates a free account with your email address.</span>
                </span>
              </label>
              {createAccount && (
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Password *</label>
                    <input
                      type="password" value={password} minLength={6}
                      onChange={e => setPassword(e.target.value)}
                      className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                      placeholder="Minimum 6 characters"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-charcoal/60 uppercase tracking-wide mb-1.5">Confirm Password *</label>
                    <input
                      type="password" value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      className="w-full px-4 py-3 border border-beige rounded-none text-sm focus:outline-none focus:border-terracotta transition-colors"
                      placeholder="Repeat password"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Terms */}
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox" checked={agreed}
              onChange={e => setAgreed(e.target.checked)}
              className="mt-0.5 accent-terracotta"
            />
            <span className="text-sm text-charcoal/70">
              I agree to the{' '}
              <Link href={'/terms' as any} className="text-terracotta hover:underline">Terms & Conditions</Link>
              {' '}and{' '}
              <Link href={'/privacy' as any} className="text-terracotta hover:underline">Privacy Policy</Link>.
            </span>
          </label>

          {error && (
            <div className="p-3 bg-red-50 border border-red-100 text-red-600 rounded-none text-sm">
              {error}
            </div>
          )}

          <button
            type="submit" disabled={loading}
            className="w-full py-4 bg-terracotta text-white font-bold uppercase tracking-widest text-sm hover:bg-terracotta/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-soft"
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

          <p className="text-xs text-center text-charcoal/40">
            Secured by Paystack · Your payment details are encrypted and never stored by us.
          </p>
        </form>

        {/* Right — Order Summary */}
        <div className="lg:col-span-2">
          <div className="border border-beige rounded-none p-6 sticky top-24">
            <h2 className="text-sm font-bold uppercase tracking-widest text-charcoal mb-5">Order Summary</h2>

            <div className="space-y-3 mb-5">
              {items.map(item => {
                const price = effectivePrice(item.book)
                return (
                  <div key={item.book.id} className="flex justify-between items-start gap-3 text-sm">
                    <span className="text-charcoal/70 line-clamp-2 flex-1 leading-snug">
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
              <div className="flex justify-between text-sm text-charcoal/60">
                <span>Subtotal</span>
                <span>₦{total.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm text-charcoal/60">
                <span>Shipping</span>
                <span>
                  {deliveryMethod === 'pickup'
                    ? 'Free (Pickup)'
                    : freeDelivery
                      ? `Free (orders ₦${FREE_DELIVERY_THRESHOLD.toLocaleString()}+)`
                      : `₦${shippingFee.toLocaleString()}`}
                </span>
              </div>
              {deliveryMethod === 'delivery' && !freeDelivery && FREE_DELIVERY_THRESHOLD > 0 && total > 0 && (
                <p className="text-xs text-charcoal/50">
                  Add ₦{(FREE_DELIVERY_THRESHOLD - total).toLocaleString()} more for free delivery.
                </p>
              )}
            </div>

            <div className="border-t border-beige mt-3 pt-4 flex justify-between font-bold text-base">
              <span className="text-charcoal">Total</span>
              <span className="text-terracotta text-lg">₦{finalTotal.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
