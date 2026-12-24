export const revalidate = 3600 // revalidate homepage data every hour

import Hero from '../components/Hero'
import Link from 'next/link'
import Image from 'next/image'
import { getGallery } from '../lib/gallery'
import { getAllCategories } from '../lib/db'
import { getSettings } from '../lib/settings'
import { parseDeliveryConfig } from '../lib/pricing'
import { BOOK_CLUB_JOIN_FORM_URL } from '../lib/book-club'
import type { Category } from '../lib/types'
import dynamic from 'next/dynamic'

const HomeShowcase = dynamic(() => import('../components/HomeShowcase'), { ssr: false })
const NewsletterSignup = dynamic(() => import('../components/NewsletterSignup'), { ssr: false })

const naira = (n: number) => `₦${n.toLocaleString()}`

export default async function Page() {
  const [gallery, categories, settings] = await Promise.all([
    getGallery().catch(() => [] as Awaited<ReturnType<typeof getGallery>>),
    getAllCategories().catch(() => [] as Category[]),
    getSettings(),
  ])
  const delivery = parseDeliveryConfig(settings)
  // The shipped default phone is a placeholder, not a real WhatsApp line.
  const phoneDigits = (settings.phone ?? '').replace(/\D/g, '')
  const whatsapp =
    phoneDigits.length >= 10 && phoneDigits !== '2348000000000' ? phoneDigits : null
  const whatsappHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hello Pen Library, I need help finding a book.')}`
    : null

  return (
    <>
      {/* Full-width hero — no container constraint */}
      <Hero />

      {/* Book sections: new arrivals, deals, featured, pre-orders, best sellers */}
      <HomeShowcase />

      {/* Shop by Category */}
      {categories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-14 sm:mb-16">
          <div className="section-divider-heading w-full justify-center">
            <span className="text-base sm:text-lg font-bold tracking-[0.12em] sm:tracking-[0.15em] uppercase text-charcoal text-center break-words">
              Shop by Category
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3">
            {categories.map(cat => (
              <Link
                key={cat.id}
                href={`/catalog?category=${encodeURIComponent(cat.name)}`}
                className="group px-4 sm:px-6 py-3 min-h-[48px] border border-beige bg-white hover:border-terracotta hover:bg-terracotta/5 transition-all duration-200 flex items-center gap-2 max-w-full"
              >
                <span className="text-sm font-semibold text-charcoal group-hover:text-terracotta transition-colors uppercase tracking-wide break-words">
                  {cat.name}
                </span>
                <span className="text-terracotta/50 group-hover:text-terracotta transition-colors text-xs shrink-0">→</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Book club, WhatsApp help and delivery — one clear action each */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-14 sm:mb-16">
        <div className="grid md:grid-cols-3 gap-4 sm:gap-6">
          <div className="p-6 sm:p-8 text-white flex flex-col" style={{ backgroundColor: '#1E3777' }}>
            <p className="text-white/60 text-[11px] font-semibold tracking-[0.25em] uppercase mb-3">Read together</p>
            <h2 className="text-2xl font-bold leading-tight mb-3">The Pen Library Book Club</h2>
            <p className="text-white/75 text-sm leading-relaxed mb-7">
              Meet other readers, discuss the books that are shaping you, and never read alone again.
            </p>
            <a
              href={BOOK_CLUB_JOIN_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto inline-flex items-center justify-center px-6 py-3 min-h-[48px] bg-terracotta text-white text-sm font-bold uppercase tracking-wide hover:opacity-90 text-center"
            >
              Join the Book Club
            </a>
          </div>

          <div className="p-6 sm:p-8 bg-white border border-beige flex flex-col">
            <p className="text-terracotta text-[11px] font-semibold tracking-[0.25em] uppercase mb-3">Need a hand?</p>
            <h2 className="text-2xl font-bold text-charcoal leading-tight mb-3">Ask us on WhatsApp</h2>
            <p className="text-charcoal/60 text-sm leading-relaxed mb-7">
              Looking for a title, unsure what to read next, or checking on an order? Message us and a real person will help.
            </p>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="mt-auto inline-flex items-center justify-center px-6 py-3 min-h-[48px] text-white text-sm font-bold uppercase tracking-wide hover:opacity-90 text-center"
                style={{ backgroundColor: '#1E3777' }}
              >
                Chat on WhatsApp
              </a>
            ) : (
              <Link
                href="/contact"
                className="mt-auto inline-flex items-center justify-center px-6 py-3 min-h-[48px] text-white text-sm font-bold uppercase tracking-wide hover:opacity-90 text-center"
                style={{ backgroundColor: '#1E3777' }}
              >
                Contact Pen Library
              </Link>
            )}
          </div>

          <div className="p-6 sm:p-8 bg-white border border-beige flex flex-col">
            <p className="text-terracotta text-[11px] font-semibold tracking-[0.25em] uppercase mb-3">Getting your books</p>
            <h2 className="text-2xl font-bold text-charcoal leading-tight mb-4">Delivery &amp; Pickup</h2>
            <dl className="text-sm text-charcoal/65 space-y-2.5">
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt>Within Port Harcourt</dt>
                <dd className="font-semibold text-charcoal">{delivery.portHarcourtFee === 0 ? 'Free' : naira(delivery.portHarcourtFee)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt>Nationwide</dt>
                <dd className="font-semibold text-charcoal">{delivery.nationwideFee === 0 ? 'Free' : naira(delivery.nationwideFee)}</dd>
              </div>
              {delivery.freeThreshold > 0 && (
                <div className="flex flex-wrap justify-between gap-x-4">
                  <dt>Orders of {naira(delivery.freeThreshold)}+</dt>
                  <dd className="font-semibold text-green-700">Free delivery</dd>
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-x-4">
                <dt>Pickup in Port Harcourt</dt>
                <dd className="font-semibold text-green-700">Free</dd>
              </div>
            </dl>
            <p className="text-xs text-charcoal/45 leading-relaxed mt-5">
              Pay securely online with Paystack at checkout.
            </p>
          </div>
        </div>
      </section>

      {/* Gallery */}
      {gallery.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-14 sm:mb-16">
          <div className="section-divider-heading w-full justify-center">
            <span className="text-base sm:text-lg font-bold tracking-[0.12em] sm:tracking-[0.15em] uppercase text-charcoal">
              Gallery
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
            {gallery.map(item => (
              <div key={item.id} className="relative group overflow-hidden aspect-square">
                <Image
                  src={item.url}
                  alt={item.title || 'Gallery image'}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                  sizes="(max-width: 768px) 50vw, 25vw"
                />
                {item.title && (
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-4 z-10">
                    <span className="text-white text-sm font-medium break-words">{item.title}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Newsletter */}
      <NewsletterSignup />
    </>
  )
}
