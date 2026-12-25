export const revalidate = 3600 // revalidate homepage data every hour

import Hero from '../components/Hero'
import Link from 'next/link'
import Image from 'next/image'
import { getGallery } from '../lib/gallery'
import { getAllBooks, getAllCategories } from '../lib/db'
import { getSettings } from '../lib/settings'
import { parseDeliveryConfig, parseGiftWrappingFee } from '../lib/pricing'
import { BOOK_CLUB_JOIN_FORM_URL } from '../lib/book-club'
import type { Book, Category } from '../lib/types'
import dynamic from 'next/dynamic'

const HomeShowcase = dynamic(() => import('../components/HomeShowcase'))
const NewsletterSignup = dynamic(() => import('../components/NewsletterSignup'))

const naira = (n: number) => `₦${n.toLocaleString()}`

export default async function Page() {
  const [gallery, categories, books, settings] = await Promise.all([
    getGallery().catch(() => [] as Awaited<ReturnType<typeof getGallery>>),
    getAllCategories().catch(() => [] as Category[]),
    getAllBooks().catch(() => [] as Book[]),
    getSettings(),
  ])
  const delivery = parseDeliveryConfig(settings)
  const wrappingFee = parseGiftWrappingFee(settings)
  // The shipped default phone is a placeholder, not a real WhatsApp line.
  const phoneDigits = (settings.phone ?? '').replace(/\D/g, '')
  const whatsapp =
    phoneDigits.length >= 10 && phoneDigits !== '2348000000000' ? phoneDigits : null
  const whatsappHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hello Pen Library, I need help finding a book.')}`
    : null

  // The hero book is a real title from the shelf when one is stocked.
  const heroBook =
    books.find(b => b.featured && b.coverUrl) ??
    books.find(b => b.bestSeller && b.coverUrl) ??
    books.find(b => b.coverUrl) ??
    books.find(b => b.featured) ??
    books[0] ??
    null

  const serviceStrip = [
    {
      title: 'Free pickup',
      text: 'Collect from us in Port Harcourt at no charge.',
    },
    {
      title: 'Delivered across Nigeria',
      text:
        `${naira(delivery.portHarcourtFee)} within Port Harcourt, ` +
        `${naira(delivery.nationwideFee)} nationwide` +
        (delivery.freeThreshold > 0
          ? `. Free on orders of ${naira(delivery.freeThreshold)} or more.`
          : '.'),
    },
    {
      title: 'Send it as a gift',
      text:
        wrappingFee > 0
          ? `Add a gift message and wrapping for ${naira(wrappingFee)} at checkout. We hide the price.`
          : 'Add a gift message and wrapping at checkout. We hide the price.',
    },
    {
      title: 'Secure payment',
      text: 'Pay online with Paystack. No account needed to check out.',
    },
  ]

  const readingPaths =
    categories.length > 0
      ? categories.map(cat => ({
          label: cat.name,
          href: `/catalog?category=${encodeURIComponent(cat.name)}`,
        }))
      : [
          { label: 'Best Sellers', href: '/catalog?sort=bestseller' },
          { label: 'New Arrivals', href: '/catalog?sort=newest' },
          { label: 'Deals', href: '/catalog?sort=deals' },
          { label: 'Pre-orders', href: '/catalog?preorder=true' },
        ]

  return (
    <>
      <Hero book={heroBook} />

      {/* Service strip — the promises, plainly */}
      <section aria-label="How ordering works" className="border-b border-beige">
        <dl className="grid gap-x-8 gap-y-8 py-12 text-center sm:grid-cols-2 sm:py-14 lg:grid-cols-4">
          {serviceStrip.map(item => (
            <div key={item.title} className="mx-auto max-w-xs">
              <span className="mx-auto block h-0.5 w-8 bg-terracotta" aria-hidden="true" />
              <dt className="mt-4 text-xs font-bold uppercase tracking-[0.18em] text-navy">
                {item.title}
              </dt>
              <dd className="mt-2 text-sm leading-relaxed text-charcoal/60">{item.text}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Curated shelf from the real catalogue */}
      <HomeShowcase initialBooks={books} />

      {/* Reading paths */}
      <section className="border-t border-beige py-16 text-center sm:py-20">
        <p className="pl-eyebrow">Where to begin</p>
        <h2 className="font-display mt-3 text-3xl font-bold text-navy sm:text-4xl">
          Reading paths
        </h2>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-charcoal/60">
          Start with the shelf that matches the season you are in.
        </p>
        <nav aria-label="Reading paths" className="mx-auto mt-10 max-w-2xl">
          <ul className="divide-y divide-beige border-y border-beige">
            {readingPaths.map((path, i) => (
              <li key={path.href}>
                <Link
                  href={path.href as any}
                  className="group flex min-h-[56px] items-center justify-between gap-4 px-2 py-3 text-left transition-colors hover:bg-white sm:px-4"
                >
                  <span className="flex min-w-0 items-baseline gap-4">
                    <span className="text-xs font-bold tracking-widest text-terracotta">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span className="font-display truncate text-lg font-bold text-navy group-hover:text-terracotta">
                      {path.label}
                    </span>
                  </span>
                  <span className="shrink-0 text-terracotta" aria-hidden="true">
                    →
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </section>

      {/* Book club + request a book */}
      <section className="grid gap-4 pb-16 sm:pb-20 md:grid-cols-2 sm:gap-6">
        <div className="flex flex-col bg-navy p-8 text-center text-white sm:p-10">
          <p className="pl-eyebrow">Read together</p>
          <h2 className="font-display mt-3 text-3xl font-bold leading-tight">
            The Pen Library Book Club
          </h2>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-white/70">
            Meet other readers, discuss the books that are shaping you, and
            never read alone again.
          </p>
          <a
            href={BOOK_CLUB_JOIN_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="pl-btn pl-btn-primary mx-auto mt-8"
          >
            Join the Book Club
          </a>
          <Link
            href="/club"
            className="mt-4 text-sm font-semibold text-white/70 underline-offset-4 hover:text-white hover:underline"
          >
            See how the club works
          </Link>
        </div>

        <div className="flex flex-col border border-beige bg-white p-8 text-center sm:p-10">
          <p className="pl-eyebrow">Looking for a title?</p>
          <h2 className="font-display mt-3 text-3xl font-bold leading-tight text-navy">
            Request a book
          </h2>
          <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-charcoal/60">
            Tell us the book you want and we will hunt it down for you. Not
            sure what to read next? Ask us and a real person will help.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/dashboard" className="pl-btn pl-btn-navy">
              Request a Book
            </Link>
            {whatsappHref ? (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="pl-btn pl-btn-outline"
              >
                Ask on WhatsApp
              </a>
            ) : (
              <Link href="/contact" className="pl-btn pl-btn-outline">
                Contact Us
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Gallery */}
      {gallery.length > 0 && (
        <section className="border-t border-beige py-16 sm:py-20">
          <div className="mb-8 text-center">
            <p className="pl-eyebrow">From our shelves</p>
            <h2 className="font-display mt-3 text-3xl font-bold text-navy sm:text-4xl">
              Gallery
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {gallery.map(item => (
              <div key={item.id} className="group relative aspect-square overflow-hidden">
                <Image
                  src={item.url}
                  alt={item.title || 'Gallery image'}
                  fill
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                  sizes="(max-width: 768px) 50vw, 25vw"
                />
                {item.title && (
                  <div className="absolute inset-0 z-10 flex items-end bg-gradient-to-t from-black/70 to-transparent p-4 opacity-0 transition-opacity group-hover:opacity-100">
                    <span className="break-words text-sm font-medium text-white">
                      {item.title}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <NewsletterSignup />
    </>
  )
}
