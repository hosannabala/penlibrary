import Link from 'next/link'
import Image from 'next/image'
import type { Book } from '@/lib/types'
import { effectivePrice } from '@/lib/pricing'

// Centered hero promise with one 3D book. The book is a real catalogue title
// when the shelf has one; before any book is stocked it falls back to a
// styled Atomic Habits cover so the hero never looks empty.

function StyledCover({ title, author }: { title: string; author: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-between bg-[#FDFBF6] px-6 py-8 text-center">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-terracotta">
          Pen Library pick
        </p>
        <p className="font-display mt-5 text-[2rem] font-bold uppercase leading-[1.08] text-navy">
          {title}
        </p>
        <span className="mx-auto mt-5 block h-0.5 w-10 bg-terracotta" aria-hidden="true" />
        <p className="mt-5 text-xs leading-relaxed text-charcoal/55">
          Tiny changes, remarkable results
        </p>
      </div>
      <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-charcoal/70">
        {author}
      </p>
    </div>
  )
}

export default function Hero({ book }: { book?: Book | null }) {
  const title = book?.title ?? 'Atomic Habits'
  const author = book?.author ?? 'James Clear'
  const href = book ? (`/catalog/${book.id}` as const) : ('/catalog' as const)

  return (
    <section className="relative left-1/2 w-screen -translate-x-1/2 overflow-hidden bg-navy text-white">
      <div className="absolute inset-x-0 top-0 h-1 bg-terracotta" aria-hidden="true" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 0%, rgba(240,122,34,0.16), transparent 65%)',
        }}
        aria-hidden="true"
      />

      <div className="pl-shell relative grid items-center gap-12 py-14 text-center sm:py-20 md:grid-cols-2 md:gap-8 md:text-left">
        <div className="mx-auto max-w-xl md:mx-0">
          <p className="pl-eyebrow">Pen Library Services · Port Harcourt</p>
          <h1 className="font-display mt-5 text-[2.75rem] font-bold leading-[1.04] sm:text-6xl lg:text-[4.25rem]">
            Books that
            <br />
            <span className="text-terracotta">build you.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-md text-base leading-relaxed text-white/65 md:mx-0 md:text-lg">
            Christian, motivational, leadership and business books, chosen with
            care and delivered across Nigeria. Sending one as a gift? Add a
            message and wrapping at checkout.
          </p>
          <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center md:justify-start">
            <Link href="/catalog" className="pl-btn pl-btn-primary">
              Browse Books
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link href="/catalog?sort=bestseller" className="pl-btn pl-btn-outline-light">
              Best Sellers
            </Link>
          </div>
        </div>

        <div className="pl-book-stage mx-auto w-full max-w-[240px] sm:max-w-[272px]">
          <Link
            href={href as any}
            className="block"
            aria-label={book ? `${title} by ${author}` : 'Browse the catalogue'}
          >
            <div className="pl-book">
              <div className="pl-book-cover aspect-[2/3] w-full bg-[#FDFBF6]">
                {book?.coverUrl ? (
                  <Image
                    src={book.coverUrl}
                    alt={`${title} cover`}
                    fill
                    priority
                    sizes="(max-width: 640px) 240px, 272px"
                    className="object-cover"
                  />
                ) : (
                  <StyledCover title={title} author={author} />
                )}
              </div>
              <div className="pl-book-pages" aria-hidden="true" />
            </div>
            <div className="pl-book-shadow" aria-hidden="true" />
          </Link>
          {book && (
            <p className="mt-2 text-center text-sm text-white/60">
              <span className="font-semibold text-white">{title}</span>
              {author ? <> · {author}</> : null}
              {' · '}
              <span className="font-bold text-terracotta">
                ₦{effectivePrice(book).toLocaleString()}
              </span>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
