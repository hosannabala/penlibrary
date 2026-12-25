export const revalidate = 3600 // revalidate homepage data every hour

import Hero from '../components/Hero'
import Link from 'next/link'
import Image from 'next/image'
import { getGallery } from '../lib/gallery'
import { getAllBooks, getAllCategories, getClubMeetings } from '../lib/db'
import { getSettings } from '../lib/settings'
import { effectivePrice, parseDeliveryConfig, parseGiftWrappingFee } from '../lib/pricing'
import { BOOK_CLUB_JOIN_FORM_URL } from '../lib/book-club'
import type { Book, Category, ClubMeeting } from '../lib/types'
import dynamic from 'next/dynamic'

const HomeShowcase = dynamic(() => import('../components/HomeShowcase'))
const NewsletterSignup = dynamic(() => import('../components/NewsletterSignup'))

const naira = (n: number) => `₦${n.toLocaleString()}`

export default async function Page() {
  const [gallery, categories, books, settings, meetings] = await Promise.all([
    getGallery().catch(() => [] as Awaited<ReturnType<typeof getGallery>>),
    getAllCategories().catch(() => [] as Category[]),
    getAllBooks().catch(() => [] as Book[]),
    getSettings(),
    getClubMeetings().catch(() => [] as ClubMeeting[]),
  ])
  const nextEvent = meetings
    .filter(m => new Date(m.date).getTime() >= new Date().setHours(0, 0, 0, 0))
    .sort((a, b) => a.date.localeCompare(b.date))[0]
  const delivery = parseDeliveryConfig(settings)
  const wrappingFee = parseGiftWrappingFee(settings)
  // The shipped default phone is a placeholder, not a real WhatsApp line.
  const phoneDigits = (settings.phone ?? '').replace(/\D/g, '')
  const whatsapp =
    phoneDigits.length >= 10 && phoneDigits !== '2348000000000' ? phoneDigits : null
  const whatsappHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent('Hello Pen Library, I need help finding a book.')}`
    : null

  // Real catalogue covers only: featured first, then best sellers, then the
  // rest of the shelf (newest first from the database), each book once.
  const rankedCovers: Book[] = []
  const seenCover = new Set<string>()
  for (const book of [
    ...books.filter(b => b.featured && b.coverUrl),
    ...books.filter(b => b.bestSeller && b.coverUrl),
    ...books.filter(b => b.coverUrl),
  ]) {
    if (seenCover.has(book.id)) continue
    seenCover.add(book.id)
    rankedCovers.push(book)
  }
  // The hero rotates through the first few covers. The gallery is the wider
  // cover wall; when the shelf is deep enough it starts after the hero books
  // so the two sections do not simply repeat each other.
  const heroBooks = rankedCovers.slice(0, 6)
  const galleryBooks =
    rankedCovers.length >= heroBooks.length + 8
      ? rankedCovers.slice(heroBooks.length, heroBooks.length + 12)
      : rankedCovers.slice(0, 12)
  const heroFallback = heroBooks.length > 0 ? null : (books[0] ?? null)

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
      <Hero books={heroBooks} book={heroFallback} />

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
          Choose the area you want to grow in.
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
          {nextEvent && (
            <Link href="/events" className="mx-auto mt-6 block w-full max-w-sm border border-white/25 text-left transition-colors hover:border-white/60">
              {nextEvent.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={nextEvent.imageUrl} alt="" className="aspect-video w-full rounded-none object-cover" />
              )}
              <span className="block p-4">
                <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-terracotta">
                  Next event · {new Date(nextEvent.date).toLocaleDateString('en-NG', { day: 'numeric', month: 'long' })}
                  {nextEvent.time ? ` · ${nextEvent.time}` : ''}
                </span>
                <span className="font-display mt-1 block break-words text-lg font-bold leading-snug">{nextEvent.title}</span>
              </span>
            </Link>
          )}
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

      {/* Gallery: real uploaded book covers, each opening its book page.
          The old gallery table is only a fallback when no cover has been
          uploaded yet, so this section is never an empty wall. */}
      {galleryBooks.length > 0 ? (
        <section className="border-t border-beige py-16 sm:py-20">
          <div className="mb-8 text-center">
            <p className="pl-eyebrow">From our shelves</p>
            <h2 className="font-display mt-3 text-3xl font-bold text-navy sm:text-4xl">
              Gallery
            </h2>
            <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-charcoal/60">
              Real covers from the catalogue. Tap any book to see it.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {galleryBooks.map(book => (
              <Link
                key={book.id}
                href={`/catalog/${book.id}` as any}
                className="group flex min-w-0 flex-col border border-beige bg-white p-3 text-center transition-shadow duration-300 hover:shadow-lift sm:p-4"
                aria-label={`${book.title} by ${book.author}`}
              >
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-cream">
                  <Image
                    src={book.coverUrl!}
                    alt={`${book.title} cover`}
                    fill
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                    sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                  />
                </div>
                <p className="mt-3 line-clamp-2 break-words text-sm font-bold leading-snug text-navy group-hover:text-terracotta">
                  {book.title}
                </p>
                {book.author && (
                  <p className="mt-1 truncate text-xs text-charcoal/55">{book.author}</p>
                )}
                <p className="mt-1.5 text-sm font-bold text-terracotta">
                  {naira(effectivePrice(book))}
                  {typeof book.salePrice === 'number' &&
                    book.salePrice > 0 &&
                    book.salePrice < book.price && (
                      <span className="ml-2 text-xs font-normal text-charcoal/40 line-through">
                        {naira(book.price)}
                      </span>
                    )}
                </p>
              </Link>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link href="/catalog" className="pl-btn pl-btn-outline">
              See every book
            </Link>
          </div>
        </section>
      ) : gallery.length > 0 ? (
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
      ) : null}

      <NewsletterSignup />
    </>
  )
}
