'use client'
import { useCart } from '../../context/CartContext'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import type { Book } from '../../lib/types'

import { parseDeliveryConfig } from '../../lib/pricing'
import { useSiteSettings } from '../../context/SiteSettingsContext'

function effectivePrice(book: Book) {
  return typeof book.salePrice === 'number' && book.salePrice > 0 && book.salePrice < book.price
    ? book.salePrice : book.price
}

export default function CartPage() {
  const { items, removeFromCart, updateQuantity, total } = useCart()
  const FREE_DELIVERY_THRESHOLD = parseDeliveryConfig(useSiteSettings()).freeThreshold
  const router = useRouter()

  if (items.length === 0) {
    return (
      <div className="mx-auto w-full max-w-3xl py-16 text-center sm:px-6">
        <h2 className="font-display text-3xl font-bold text-navy">Your cart is empty</h2>
        <p className="mt-2 text-charcoal/60">Looks like you haven&apos;t added any books yet.</p>
        <Link
          href="/catalog"
          className="mt-6 inline-flex min-h-[44px] items-center rounded-none bg-terracotta px-6 text-sm font-bold uppercase tracking-wide text-white transition-opacity hover:opacity-90"
        >
          Browse books
        </Link>
      </div>
    )
  }

  const freeDelivery = FREE_DELIVERY_THRESHOLD > 0 && total >= FREE_DELIVERY_THRESHOLD
  const awayFromFree = FREE_DELIVERY_THRESHOLD - total
  const progress = FREE_DELIVERY_THRESHOLD > 0 ? Math.min(100, Math.round((total / FREE_DELIVERY_THRESHOLD) * 100)) : 100

  return (
    <div className="mx-auto w-full max-w-5xl py-6 sm:py-8">
      {/* Steps */}
      <ol className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] font-semibold uppercase tracking-wider sm:justify-start" aria-label="Checkout steps">
        <li className="text-terracotta" aria-current="step">Cart</li>
        <li aria-hidden="true" className="text-charcoal/30">›</li>
        <li className="text-charcoal/40">Checkout</li>
        <li aria-hidden="true" className="text-charcoal/30">›</li>
        <li className="text-charcoal/40">Complete</li>
      </ol>

      <h1 className="font-display mt-4 text-center text-3xl font-bold text-navy sm:text-left">
        Your cart <span className="text-sm font-semibold text-charcoal/50">({items.reduce((n, i) => n + i.quantity, 0)} {items.reduce((n, i) => n + i.quantity, 0) === 1 ? 'book' : 'books'})</span>
      </h1>

      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        {/* One card per book */}
        <div className="space-y-3">
          {items.map(item => {
            const price = effectivePrice(item.book)
            const isSale = price < item.book.price
            return (
              <article key={item.book.id} className="border border-beige bg-white p-4 sm:p-5">
                <div className="flex gap-4">
                  {item.book.coverUrl ? (
                    <Link href={`/catalog/${item.book.id}` as any} className="shrink-0" aria-label={item.book.title}>
                      <div className="relative h-24 w-[68px] overflow-hidden rounded-none shadow-sm">
                        <Image src={item.book.coverUrl} alt={item.book.title} fill className="object-cover" sizes="68px" />
                      </div>
                    </Link>
                  ) : (
                    <div className="flex h-24 w-[68px] shrink-0 items-center justify-center rounded-none bg-beige text-2xl font-bold text-charcoal/30">
                      {item.book.title[0]}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/catalog/${item.book.id}` as any}
                      className="line-clamp-2 text-sm font-semibold leading-snug text-charcoal transition-colors hover:text-terracotta"
                    >
                      {item.book.title}
                    </Link>
                    <p className="mt-1 truncate text-xs text-charcoal/50">{item.book.author}</p>
                    <p className="mt-2 text-sm">
                      <span className={`font-bold ${isSale ? 'text-terracotta' : 'text-charcoal'}`}>
                        ₦{price.toLocaleString()}
                      </span>
                      {isSale && (
                        <span className="ml-2 text-xs text-charcoal/40 line-through">
                          ₦{item.book.price.toLocaleString()}
                        </span>
                      )}
                      <span className="ml-1 text-xs text-charcoal/40">each</span>
                    </p>
                  </div>
                </div>

                {/* Quantity + line total + remove, one aligned row */}
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-beige pt-3">
                  <div className="flex items-center overflow-hidden rounded-none border border-beige">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.book.id, item.quantity - 1)}
                      className="flex h-11 w-11 items-center justify-center text-lg text-charcoal/60 transition-colors hover:bg-beige hover:text-terracotta"
                      aria-label={`Decrease quantity of ${item.book.title}`}
                    >
                      −
                    </button>
                    <span className="w-9 text-center text-sm font-semibold text-charcoal" aria-label={`Quantity ${item.quantity}`}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.book.id, Math.min(item.book.stock, item.quantity + 1))}
                      className="flex h-11 w-11 items-center justify-center text-lg text-charcoal/60 transition-colors hover:bg-beige hover:text-terracotta"
                      aria-label={`Increase quantity of ${item.book.title}`}
                    >
                      +
                    </button>
                  </div>

                  <p className="text-sm text-charcoal/60">
                    Line total{' '}
                    <span className="font-bold text-charcoal">₦{(price * item.quantity).toLocaleString()}</span>
                  </p>

                  <button
                    type="button"
                    onClick={() => removeFromCart(item.book.id)}
                    className="ml-auto inline-flex min-h-[44px] items-center rounded-none px-2 text-sm font-semibold text-red-600 transition-colors hover:bg-red-50"
                    aria-label={`Remove ${item.book.title} from cart`}
                  >
                    Remove
                  </button>
                </div>
              </article>
            )
          })}

          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center text-sm font-medium text-charcoal/50 transition-colors hover:text-terracotta"
          >
            ← Continue shopping
          </Link>
        </div>

        {/* Totals, directly below the items on phones */}
        <div className="border border-beige bg-white p-5 sm:p-6 lg:sticky lg:top-24">
          <h2 className="text-center text-sm font-bold uppercase tracking-[0.18em] text-navy sm:text-left">Cart totals</h2>

          <div className="mt-4 rounded-none bg-sage/60 p-3">
            {freeDelivery ? (
              <p className="text-sm font-semibold text-navy">
                You have free delivery (orders ₦{FREE_DELIVERY_THRESHOLD.toLocaleString()}+).
              </p>
            ) : (
              <p className="text-sm text-charcoal/70">
                Add <span className="font-bold text-navy">₦{awayFromFree.toLocaleString()}</span> more for free delivery.
              </p>
            )}
            <div className="mt-2 h-2 overflow-hidden rounded-none bg-white" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to free delivery">
              <div className="h-full rounded-none bg-terracotta transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-charcoal/70">Subtotal</dt>
              <dd className="font-semibold text-charcoal">₦{total.toLocaleString()}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-charcoal/70">Shipping</dt>
              <dd className="text-right text-xs italic text-charcoal/50">
                {freeDelivery ? 'Free' : 'Calculated at checkout'}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-beige pt-4">
            <span className="font-bold text-charcoal">Total</span>
            <span className="text-lg font-bold text-navy">₦{total.toLocaleString()}</span>
          </div>
          <p className="mt-1 text-left text-xs text-charcoal/40">
            {freeDelivery ? 'Delivery is free on this order.' : 'Delivery fee is added at checkout.'}
          </p>

          <button
            type="button"
            onClick={() => router.push('/checkout')}
            className="mt-5 min-h-[48px] w-full rounded-none bg-navy text-sm font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
          >
            Proceed to checkout
          </button>
          <p className="mt-3 text-center text-xs text-charcoal/40">Secured by Paystack · Encrypted checkout</p>
          <p className="mt-2 text-center text-xs leading-relaxed text-charcoal/50">
            Sending these as a gift? You can add a message and wrapping at checkout.
          </p>
        </div>
      </div>
    </div>
  )
}
