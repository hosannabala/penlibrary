'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { getAllBooks, getBook, getWishlist, toggleWishlist } from '../../../lib/db'
import type { Book } from '../../../lib/types'
import { useCart } from '../../../context/CartContext'
import { useAuth } from '../../../context/AuthContext'
import { useSiteSettings } from '../../../context/SiteSettingsContext'
import { parseDeliveryConfig } from '../../../lib/pricing'
import { showStockCountToCustomers } from '../../../lib/settings'
import ProductCard from '@/components/ProductCard'

type Props = { params: { id: string } }

const naira = (n: number) => `₦${n.toLocaleString()}`

/** Hide placeholder / test copy that was never meant for customers. */
function cleanDescription(raw?: string): string | null {
  const text = (raw ?? '').trim()
  if (!text) return null
  if (/lorem|placeholder/i.test(text)) return null
  if (text.length < 140 && /\b(test|testing|dummy|sample|asdf|tbd|coming soon)\b/i.test(text)) return null
  return text
}

/** Optional bibliographic fields, shown only when the data actually has them. */
function detailRows(book: Book): { label: string; value: string }[] {
  const extra = book as Book & Record<string, unknown>
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const v = extra[key]
      if (v != null && String(v).trim() !== '' && String(v).trim() !== '0') return String(v).trim()
    }
    return null
  }
  const rows: { label: string; value: string }[] = []
  const add = (label: string, value: string | null) => {
    if (value) rows.push({ label, value })
  }
  add('Category', book.category || null)
  add('Pages', pick('pages', 'pageCount', 'page_count'))
  add('Format', pick('format'))
  add('Language', pick('language'))
  add('Year published', pick('year', 'publishedYear', 'published_year', 'publicationYear'))
  add('Publisher', pick('publisher'))
  add('ISBN', book.isbn || pick('isbn'))
  return rows
}

/** Real WhatsApp number from settings; the shipped default is a placeholder. */
function whatsappNumber(phone?: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 10 || digits === '2348000000000') return null
  return digits
}

export default function ProductPage({ params }: Props) {
  const { id } = params
  const [book, setBook] = useState<Book | null>(null)
  const [related, setRelated] = useState<Book[]>([])
  const [loading, setLoading] = useState(true)
  const [quantity, setQuantity] = useState(1)
  const [isWishlisted, setIsWishlisted] = useState(false)
  const [wishlistLoading, setWishlistLoading] = useState(false)
  const [cartMsg, setCartMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const { addToCart } = useCart()
  const { user, loginWithGoogle } = useAuth()
  const settings = useSiteSettings()
  const delivery = parseDeliveryConfig(settings)
  const whatsapp = whatsappNumber(settings.phone)

  useEffect(() => {
    async function load() {
      try {
        const data = await getBook(id)
        setBook(data)
        if (user && data) {
          const wishlist = await getWishlist(user.uid)
          setIsWishlisted(wishlist.includes(id))
        }
        if (data?.category) {
          const all = await getAllBooks().catch(() => [] as Book[])
          setRelated(
            all
              .filter(b => b.id !== data.id && b.category?.toLowerCase() === data.category.toLowerCase())
              .slice(0, 4)
          )
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, user])

  async function handleWishlist() {
    if (!user) {
      loginWithGoogle()
      return
    }
    setWishlistLoading(true)
    try {
      const updated = await toggleWishlist(user.uid, id)
      setIsWishlisted(updated.includes(id))
    } catch {
      // silently fail wishlist errors
    } finally {
      setWishlistLoading(false)
    }
  }

  function handleAddToCart() {
    if (!book) return
    addToCart(book, quantity)
    setCartMsg({ type: 'success', text: `${quantity > 1 ? `${quantity}× ` : ''}${book.title} added to cart.` })
    setTimeout(() => setCartMsg(null), 4000)
  }

  if (loading) {
    return (
      <div className="py-8 max-w-5xl mx-auto" aria-busy="true" aria-label="Loading book">
        <div className="grid md:grid-cols-2 gap-8 md:gap-16 animate-pulse">
          <div className="aspect-[2/3] bg-beige w-full max-w-[280px] sm:max-w-sm mx-auto" />
          <div className="flex flex-col gap-3">
            <div className="h-3 bg-beige w-1/3" />
            <div className="h-8 bg-beige w-full" />
            <div className="h-8 bg-beige w-2/3" />
            <div className="h-4 bg-beige w-1/2" />
            <div className="h-10 bg-beige w-1/3 mt-4" />
            <div className="h-12 bg-beige w-full mt-4" />
            <div className="h-24 bg-beige w-full mt-2" />
          </div>
        </div>
      </div>
    )
  }

  if (!book) return (
    <div className="py-20 px-4 text-center">
      <h2 className="text-xl font-semibold mb-4">Book Not Found</h2>
      <p className="text-charcoal/60 text-sm mb-6">This title may have sold out or moved. Browse the catalogue, or request it and we will look for it.</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/catalog" className="px-6 py-3 bg-terracotta text-white text-sm font-bold uppercase tracking-wide hover:opacity-90">Back to Catalogue</Link>
        <Link href="/dashboard" className="px-6 py-3 border border-charcoal/20 text-charcoal text-sm font-bold uppercase tracking-wide hover:border-terracotta hover:text-terracotta">Request this book</Link>
      </div>
    </div>
  )

  const price = typeof book.salePrice === 'number' && book.salePrice > 0 && book.salePrice < book.price ? book.salePrice : book.price
  const isSale = price < book.price
  const discount = isSale ? Math.round(((book.price - price) / book.price) * 100) : 0
  const outOfStock = book.stock === 0 && !book.preOrder
  const lowStock = !book.preOrder && book.stock > 0 && book.stock <= 5
  const description = cleanDescription(book.description)
  const details = detailRows(book)
  const maxQty = book.stock > 0 ? book.stock : 10
  const whatsappHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(`Hello Pen Library, I have a question about "${book.title}" by ${book.author}.`)}`
    : null

  return (
    <div className="mx-auto max-w-5xl py-8 sm:py-12 lg:max-w-6xl lg:py-16">
      <Link href="/catalog" className="inline-flex items-center gap-1 text-sm text-charcoal/50 hover:text-terracotta transition-colors mb-8">
        ← Back to Catalogue
      </Link>

      <div className="grid gap-8 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start md:gap-14 lg:gap-20">
        {/* Cover */}
        <div className="relative mx-auto aspect-[2/3] w-full max-w-[280px] self-start overflow-hidden border border-beige bg-white shadow-lift sm:max-w-sm md:mx-0 md:max-w-md lg:max-w-[440px]">
          {book.coverUrl ? (
            <Image src={book.coverUrl} alt={book.title} fill className="object-cover" priority sizes="(max-width: 768px) 280px, 400px" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-charcoal/20 font-bold text-8xl select-none">
              {book.title[0]}
            </div>
          )}
          {book.preOrder && (
            <span className="absolute left-3 bottom-3 px-3 py-1 text-white text-xs font-semibold" style={{ backgroundColor: '#1E3777' }}>
              Pre-order
            </span>
          )}
          {isSale && (
            <span className="absolute right-3 top-3 px-3 py-1 bg-terracotta text-white text-xs font-bold">
              Save {discount}%
            </span>
          )}
          {outOfStock && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <span className="px-4 py-2 bg-white text-charcoal text-sm font-semibold">Out of Stock</span>
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex min-w-0 flex-col text-center md:text-left">
          {book.category && (
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta mb-2 break-words">{book.category}</div>
          )}
          <h1 className="font-display mb-2 break-words text-3xl font-bold leading-tight text-navy md:text-[2.75rem] lg:text-5xl lg:leading-[1.08]">{book.title}</h1>
          <p className="text-base md:text-lg text-charcoal/60 mb-5 break-words">by {book.author}</p>

          <div className="mb-3 flex flex-wrap items-baseline justify-center gap-x-3 gap-y-1 md:justify-start">
            <span className="text-3xl font-bold text-terracotta">{naira(price)}</span>
            {isSale && (
              <>
                <span className="text-xl line-through text-charcoal/40">{naira(book.price)}</span>
                <span className="text-sm font-semibold text-terracotta">You save {naira(book.price - price)}</span>
              </>
            )}
          </div>

          <p className={`text-sm font-medium mb-6 ${outOfStock ? 'text-charcoal/50' : 'text-green-700'}`}>
            {book.preOrder
              ? 'Available on pre-order'
              : outOfStock
              ? 'Out of stock right now'
              : lowStock && showStockCountToCustomers(settings)
              ? `Only ${book.stock} ${book.stock === 1 ? 'copy' : 'copies'} left in stock`
              : 'In stock'}
          </p>

          {/* Quantity + Add to cart */}
          {!outOfStock ? (
            <div className="mb-4 flex flex-wrap justify-center gap-3 md:justify-start">
              <div className="flex items-center border border-charcoal/15 overflow-hidden shrink-0">
                <button
                  onClick={() => setQuantity(Math.max(1, quantity - 1))}
                  disabled={quantity <= 1}
                  aria-label="Reduce quantity"
                  className="w-11 h-12 flex items-center justify-center text-charcoal/60 hover:text-terracotta hover:bg-beige transition-colors text-xl disabled:opacity-30"
                >
                  −
                </button>
                <span className="w-10 text-center font-bold text-charcoal" aria-label={`Quantity ${quantity}`}>{quantity}</span>
                <button
                  onClick={() => setQuantity(Math.min(maxQty, quantity + 1))}
                  disabled={quantity >= maxQty}
                  aria-label="Increase quantity"
                  className="w-11 h-12 flex items-center justify-center text-charcoal/60 hover:text-terracotta hover:bg-beige transition-colors text-xl disabled:opacity-30"
                >
                  +
                </button>
              </div>
              <button
                onClick={handleAddToCart}
                className="flex-1 min-w-[170px] px-6 py-3 bg-terracotta text-white font-bold uppercase tracking-wide hover:opacity-90 transition-opacity shadow-soft"
              >
                {book.preOrder ? 'Pre-order Now' : 'Add to Cart'}
              </button>
            </div>
          ) : (
            <div className="mb-4 flex flex-wrap justify-center gap-3 md:justify-start">
              <span className="flex-1 min-w-[170px] py-3 px-6 bg-charcoal/5 text-charcoal/50 text-center font-semibold text-sm">
                Out of Stock
              </span>
              <Link href="/dashboard" className="flex-1 min-w-[170px] py-3 px-6 text-white text-center font-bold uppercase tracking-wide text-sm hover:opacity-90" style={{ backgroundColor: '#1E3777' }}>
                Request this book
              </Link>
            </div>
          )}

          {/* Cart feedback */}
          {cartMsg && (
            <div className={`px-4 py-3 text-sm font-medium mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 ${
              cartMsg.type === 'success' ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-red-50 text-red-600 border border-red-100'
            }`}>
              <span className="break-words">{cartMsg.text}</span>
              {cartMsg.type === 'success' && (
                <Link href="/cart" className="font-bold underline underline-offset-2">View cart</Link>
              )}
            </div>
          )}

          <div className="mb-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 md:justify-start">
            <button onClick={handleWishlist} disabled={wishlistLoading}
              className={`flex items-center gap-2 text-sm font-medium transition-colors min-h-[44px] ${
                isWishlisted ? 'text-terracotta' : 'text-charcoal/50 hover:text-terracotta'
              }`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill={isWishlisted ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              {wishlistLoading ? 'Saving...' : (isWishlisted ? 'Saved to Wishlist' : 'Save to Wishlist')}
            </button>
            {whatsappHref && (
              <a href={whatsappHref} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-sm font-medium text-charcoal/60 hover:text-terracotta transition-colors min-h-[44px]">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
                Ask about this book on WhatsApp
              </a>
            )}
          </div>

          {/* Delivery and pickup, from site settings */}
          <div className="mb-6 border border-beige bg-white p-5">
            <h2 className="mb-4 text-center text-xs font-bold uppercase tracking-[0.15em] text-charcoal">Delivery and pickup</h2>
            <dl className="space-y-3 text-sm text-charcoal/70">
              <div className="flex items-baseline justify-between gap-4">
                <dt>Within Port Harcourt</dt>
                <dd className="shrink-0 font-semibold text-charcoal">{delivery.portHarcourtFee === 0 ? 'Free' : naira(delivery.portHarcourtFee)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt>Outside Port Harcourt</dt>
                <dd className="shrink-0 font-semibold text-charcoal">{delivery.nationwideFee === 0 ? 'Free' : naira(delivery.nationwideFee)}</dd>
              </div>
              {delivery.freeThreshold > 0 && (
                <div className="flex items-baseline justify-between gap-4">
                  <dt>Orders from {naira(delivery.freeThreshold)}</dt>
                  <dd className="shrink-0 font-semibold text-green-700">Free delivery</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-4">
                <dt>Pickup</dt>
                <dd className="shrink-0 font-semibold text-green-700">Free</dd>
              </div>
              {settings.pickup_address && (
                <p className="text-center text-[13px] leading-relaxed text-charcoal/55">{settings.pickup_address}</p>
              )}
            </dl>
            <p className="mt-4 border-t border-beige pt-4 text-center text-sm leading-relaxed text-charcoal/60">
              Sending it as a gift? Add a message and wrapping at checkout. We will hide the price.
            </p>
          </div>

          {/* Trust row */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
            <div className="border border-beige px-2 py-3 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-charcoal break-words">Secure payment</p>
              <p className="text-[11px] sm:text-xs text-charcoal/50 mt-0.5 break-words">Pay safely with Paystack</p>
            </div>
            <div className="border border-beige px-2 py-3 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-charcoal break-words">Delivery</p>
              <p className="text-[11px] sm:text-xs text-charcoal/50 mt-0.5 break-words">Port Harcourt &amp; nationwide</p>
            </div>
            <div className="border border-beige px-2 py-3 min-w-0">
              <p className="text-xs sm:text-sm font-bold text-charcoal break-words">Need help?</p>
              {whatsappHref ? (
                <a href={whatsappHref} target="_blank" rel="noreferrer" className="text-[11px] sm:text-xs text-terracotta font-semibold mt-0.5 inline-block break-words hover:underline">
                  Chat on WhatsApp
                </a>
              ) : (
                <Link href="/contact" className="text-[11px] sm:text-xs text-terracotta font-semibold mt-0.5 inline-block break-words hover:underline">
                  Contact us
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Description */}
      <section className="mx-auto mt-14 max-w-3xl border-t border-beige pt-10 text-center md:mx-0 md:text-left">
        <h2 className="font-display mb-4 text-2xl font-bold text-navy">About this book</h2>
        {description ? (
          <p className="text-charcoal/70 leading-relaxed text-sm sm:text-base whitespace-pre-line break-words">{description}</p>
        ) : (
          <p className="text-charcoal/60 leading-relaxed text-sm sm:text-base">
            We have not added a description for this title yet.
            {whatsappHref ? (
              <> <a href={whatsappHref} target="_blank" rel="noreferrer" className="text-terracotta font-semibold hover:underline">Ask us on WhatsApp</a> and we will tell you more about it.</>
            ) : (
              <> <Link href="/contact" className="text-terracotta font-semibold hover:underline">Contact us</Link> and we will tell you more about it.</>
            )}
          </p>
        )}
      </section>

      {/* Details */}
      {details.length > 0 && (
        <section className="mt-10 max-w-3xl lg:max-w-4xl">
          <h2 className="font-display mb-4 text-center text-2xl font-bold text-navy md:text-left">Book details</h2>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {details.map(row => (
              <div key={row.label} className="min-w-0 border border-beige bg-white px-4 py-3 md:px-5 md:py-4">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-charcoal/45">{row.label}</dt>
                <dd className="text-sm font-medium text-charcoal mt-1 break-words">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Related books */}
      {related.length > 0 && (
        <section className="mt-14">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
            <h2 className="font-display text-2xl font-bold text-navy">More in {book.category}</h2>
            <Link
              href={`/catalog?category=${encodeURIComponent(book.category)}`}
              className="text-sm font-semibold text-terracotta hover:underline"
            >
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-4 lg:gap-x-8">
            {related.map(b => (
              <ProductCard key={b.id} book={b} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
