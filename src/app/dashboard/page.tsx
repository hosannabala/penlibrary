'use client'
import { getUserOrders } from '../../lib/orders'
import { getUserRequests, createRequest } from '../../lib/requests'
import { getWishlist, getBooksByIds } from '../../lib/db'
import type { Order, Book } from '../../lib/types'
import type { BookRequest } from '../../lib/requests'
import { useAuth } from '../../context/AuthContext'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { useState, useEffect } from 'react'

const STATUS_STYLES: Record<string, string> = {
  delivered: 'bg-green-50 text-green-700 border-green-200',
  paid: 'bg-blue-50 text-blue-700 border-blue-200',
  processing: 'bg-blue-50 text-blue-700 border-blue-200',
  shipped: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  cancelled: 'bg-red-50 text-red-600 border-red-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  fulfilled: 'bg-green-50 text-green-700 border-green-200',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-none border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${STATUS_STYLES[status] ?? 'bg-gray-50 text-gray-600 border-gray-200'}`}>
      {status}
    </span>
  )
}

type Tab = 'orders' | 'requests' | 'wishlist'

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth()
  const router = useRouter()
  const [orders, setOrders] = useState<Order[]>([])
  const [requests, setRequests] = useState<BookRequest[]>([])
  const [wishlist, setWishlist] = useState<Book[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('orders')
  const [showRequestForm, setShowRequestForm] = useState(false)

  const [reqTitle, setReqTitle] = useState('')
  const [reqAuthor, setReqAuthor] = useState('')
  const [reqStatus, setReqStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [reqError, setReqError] = useState('')

  useEffect(() => {
    if (!authLoading && !user) {
      router.push('/')
      return
    }
    if (!user) return

    Promise.allSettled([
      getUserOrders(user.uid),
      getUserRequests(user.uid),
      getWishlist(user.uid).then(ids => getBooksByIds(ids)),
    ]).then(([ordersRes, requestsRes, wishlistRes]) => {
      if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value)
      if (requestsRes.status === 'fulfilled') setRequests(requestsRes.value)
      if (wishlistRes.status === 'fulfilled') setWishlist(wishlistRes.value)
    }).finally(() => setLoading(false))
  }, [user, authLoading, router])

  if (authLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <svg className="h-6 w-6 animate-spin text-terracotta" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" className="opacity-25" />
          <path d="M4 12a8 8 0 018-8" stroke="currentColor" strokeWidth="4" className="opacity-75" />
        </svg>
      </div>
    )
  }

  async function handleRequestSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!user) return
    setReqStatus('loading')
    setReqError('')
    try {
      await createRequest({
        userId: user.uid,
        userName: user.displayName || 'Unknown',
        bookTitle: reqTitle,
        author: reqAuthor,
        status: 'pending',
        createdAt: new Date().toISOString(),
      })
      setReqTitle('')
      setReqAuthor('')
      setReqStatus('success')
      const updated = await getUserRequests(user.uid)
      setRequests(updated)
      setTimeout(() => { setReqStatus('idle'); setShowRequestForm(false) }, 4000)
    } catch {
      setReqStatus('error')
      setReqError('Failed to submit request. Please try again.')
    }
  }

  const stats: { key: Tab; label: string; value: number }[] = [
    { key: 'orders', label: 'Orders', value: orders.length },
    { key: 'requests', label: 'Requests', value: requests.length },
    { key: 'wishlist', label: 'Wishlist', value: wishlist.length },
  ]

  return (
    <div className="mx-auto w-full max-w-3xl py-6 sm:py-8">
      {/* Compact profile header: navy initial avatar, name + email one block */}
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-none bg-navy text-lg font-bold uppercase text-white"
        >
          {user.displayName?.[0] || user.email?.[0] || 'U'}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold leading-tight text-charcoal">
            {user.displayName || 'My Account'}
          </h1>
          <p className="truncate text-sm text-charcoal/50">{user.email}</p>
        </div>
      </div>

      {/* Slim stats strip — each stat opens its tab */}
      <div className="mt-5 grid grid-cols-3 divide-x divide-beige rounded-none border border-beige">
        {stats.map(stat => (
          <button
            key={stat.key}
            type="button"
            onClick={() => setTab(stat.key)}
            aria-pressed={tab === stat.key}
            className={`min-h-[52px] px-2 py-2 text-center transition-colors ${tab === stat.key ? 'bg-sage/60' : 'hover:bg-offwhite'}`}
          >
            <span className="block text-base font-bold leading-tight text-navy">{stat.value}</span>
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-charcoal/50">
              {stat.label}
            </span>
          </button>
        ))}
      </div>

      {/* Tabs: one section at a time */}
      <div className="mt-6 flex gap-1 border-b border-beige" role="tablist" aria-label="Account sections">
        {stats.map(stat => (
          <button
            key={stat.key}
            type="button"
            role="tab"
            aria-selected={tab === stat.key}
            onClick={() => setTab(stat.key)}
            className={`-mb-px min-h-[44px] border-b-2 px-3 text-sm font-semibold transition-colors sm:px-4 ${
              tab === stat.key
                ? 'border-terracotta text-navy'
                : 'border-transparent text-charcoal/50 hover:text-charcoal'
            }`}
          >
            {stat.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === 'orders' && (
          <section aria-label="Order history">
            <h2 className="text-left text-base font-bold text-charcoal">Order history</h2>
            {loading ? (
              <p className="py-4 text-sm text-charcoal/50">Loading orders…</p>
            ) : orders.length === 0 ? (
              <div className="mt-3 rounded-none border border-beige p-6 text-left">
                <p className="text-sm text-charcoal/60">No orders yet.</p>
                <Link
                  href="/catalog"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-none bg-terracotta px-5 text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
                >
                  Browse books
                </Link>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                {orders.map(order => (
                  <article key={order.id} className="rounded-none border border-beige p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-charcoal">
                          Order #{order.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="mt-0.5 text-xs text-charcoal/40">
                          {order.createdAt
                            ? new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                            : 'Not set'}
                        </p>
                      </div>
                      <StatusBadge status={order.status} />
                    </div>
                    {order.isGift && (
                      <p className="mt-2 text-xs font-semibold text-navy">
                        Gift{order.giftReceiverName ? <> for {order.giftReceiverName}</> : null}
                        {order.giftWrapping ? ' · wrapped' : ''} · price hidden
                      </p>
                    )}
                    <div className="mt-3 space-y-1.5">
                      {order.items.map((item, i) => (
                        <div key={i} className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-charcoal/70">
                            {item.book.title} <span className="text-charcoal/40">×{item.quantity}</span>
                          </span>
                          <span className="shrink-0 font-medium text-charcoal">
                            ₦{(item.book.price * item.quantity).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-beige pt-3">
                      <span className="text-xs font-semibold uppercase tracking-wide text-charcoal/40">Total</span>
                      <span className="font-bold text-navy">₦{order.total.toLocaleString()}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'requests' && (
          <section aria-label="Book requests">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-left text-base font-bold text-charcoal">My book requests</h2>
              <button
                type="button"
                onClick={() => setShowRequestForm(v => !v)}
                aria-expanded={showRequestForm}
                className="inline-flex min-h-[44px] items-center rounded-none bg-navy px-4 text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
              >
                {showRequestForm ? 'Close' : 'Request a book'}
              </button>
            </div>

            {showRequestForm && (
              <div className="mt-3 rounded-none border border-beige p-4">
                <p className="text-sm text-charcoal/60">
                  Can&apos;t find what you&apos;re looking for? Tell us and we&apos;ll try to source it.
                </p>
                {reqStatus === 'success' ? (
                  <div className="mt-4 rounded-none border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700">
                    Request submitted! We&apos;ll be in touch.
                  </div>
                ) : (
                  <form onSubmit={handleRequestSubmit} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="req-title" className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-charcoal/50">
                        Book title *
                      </label>
                      <input
                        id="req-title"
                        value={reqTitle}
                        onChange={e => setReqTitle(e.target.value)}
                        className="w-full rounded-none border border-beige px-3 py-2.5 text-sm focus:border-navy/50 focus:outline-none"
                        placeholder="e.g. The Psychology of Money"
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="req-author" className="mb-1.5 block text-[11px] font-bold uppercase tracking-widest text-charcoal/50">
                        Author *
                      </label>
                      <input
                        id="req-author"
                        value={reqAuthor}
                        onChange={e => setReqAuthor(e.target.value)}
                        className="w-full rounded-none border border-beige px-3 py-2.5 text-sm focus:border-navy/50 focus:outline-none"
                        placeholder="e.g. Morgan Housel"
                        required
                      />
                    </div>
                    {reqStatus === 'error' && <p className="text-xs text-red-600">{reqError}</p>}
                    <button
                      type="submit"
                      disabled={reqStatus === 'loading'}
                      className="min-h-[44px] w-full rounded-none bg-terracotta text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {reqStatus === 'loading' ? 'Submitting…' : 'Submit request'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {loading ? (
              <p className="py-4 text-sm text-charcoal/50">Loading requests…</p>
            ) : requests.length === 0 ? (
              <p className="mt-3 rounded-none border border-beige p-4 text-sm text-charcoal/60">
                No requests yet. Tap “Request a book” if there is a title you want us to find.
              </p>
            ) : (
              <div className="mt-3 space-y-3">
                {requests.map(req => (
                  <article key={req.id} className="flex items-center justify-between gap-3 rounded-none border border-beige p-4">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-charcoal">{req.bookTitle}</p>
                      <p className="truncate text-xs text-charcoal/50">by {req.author}</p>
                      <p className="mt-0.5 text-xs text-charcoal/40">
                        {new Date(req.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                    <StatusBadge status={req.status} />
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'wishlist' && (
          <section aria-label="Wishlist">
            <h2 className="text-left text-base font-bold text-charcoal">My wishlist</h2>
            {loading ? (
              <p className="py-4 text-sm text-charcoal/50">Loading wishlist…</p>
            ) : wishlist.length === 0 ? (
              <div className="mt-3 rounded-none border border-beige p-6 text-left">
                <p className="text-sm text-charcoal/60">No items saved yet.</p>
                <Link
                  href="/catalog"
                  className="mt-4 inline-flex min-h-[44px] items-center rounded-none bg-terracotta px-5 text-xs font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90"
                >
                  Browse books
                </Link>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {wishlist.map(book => (
                  <Link
                    key={book.id}
                    href={`/catalog/${book.id}` as any}
                    className="group flex gap-3 rounded-none border border-beige p-3 transition-colors hover:border-terracotta/50"
                  >
                    <div className="relative h-16 w-12 shrink-0 overflow-hidden rounded-none bg-beige">
                      {book.coverUrl ? (
                        <Image src={book.coverUrl} alt={book.title} fill className="object-cover" sizes="48px" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-lg font-bold text-charcoal/30">
                          {book.title[0]}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-sm font-semibold leading-snug text-charcoal group-hover:text-terracotta">
                        {book.title}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-charcoal/50">{book.author}</p>
                      <p className="mt-1.5 text-sm font-bold text-terracotta">₦{book.price.toLocaleString()}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
