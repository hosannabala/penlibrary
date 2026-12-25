import Link from 'next/link'
import Image from 'next/image'
import type { Book } from '@/lib/types'
import { effectivePrice } from '@/lib/pricing'

// Approved sample hero: warm off-white room, centered serif promise, one 3D
// book standing on an arched plinth, visible in the first mobile viewport.

function StyledCover({ title, author }: { title: string; author: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-between bg-[#FDFBF6] px-5 py-7 text-center">
      <div>
        <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-terracotta">
          Pen Library pick
        </p>
        <p className="font-display mt-4 text-[1.65rem] font-bold uppercase leading-[1.08] text-navy">
          {title}
        </p>
        <span className="mx-auto mt-4 block h-0.5 w-10 bg-terracotta" aria-hidden="true" />
        <p className="mt-4 text-[11px] leading-relaxed text-charcoal/55">
          Tiny changes, remarkable results
        </p>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-charcoal/70">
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
    <section className="relative left-1/2 w-screen -translate-x-1/2 overflow-hidden bg-[#F7F1E6] text-navy">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 60% at 50% 0%, rgba(240,122,34,0.10), transparent 65%)',
        }}
        aria-hidden="true"
      />
      <div className="pl-shell relative grid items-center gap-6 py-8 text-center sm:py-14 md:grid-cols-2 md:gap-10 md:py-20 md:text-left">
        <div className="mx-auto max-w-xl md:mx-0">
          <p className="pl-eyebrow">Pen Library Services · Knowledge covers the earth</p>
          <h1 className="font-display mt-3 text-[2.6rem] font-bold leading-[1.02] sm:text-6xl lg:text-[4.25rem]">
            Books for the <em className="text-terracotta">season</em> you are in.
          </h1>
          <p className="mx-auto mt-4 hidden max-w-md text-base leading-relaxed text-charcoal/60 sm:block md:mx-0 md:text-lg">
            Christian, motivational, leadership and business books, chosen by
            hand in Port Harcourt and delivered to your door anywhere in Nigeria.
          </p>
          <div className="mt-6 hidden flex-col items-stretch justify-center gap-3 sm:flex sm:flex-row sm:items-center md:justify-start">
            <Link href="/catalog" className="pl-btn pl-btn-navy">
              Browse books
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <Link href="/club" className="text-sm font-bold text-navy">
              Join the Book Club <span className="text-terracotta">→</span>
            </Link>
          </div>
          <p className="mt-8 hidden text-sm text-charcoal/55 sm:block">
            <strong className="text-navy">Hand-checked copies</strong> · Wrapped with care · Free delivery over ₦20,000
          </p>
        </div>

        {/* Arched plinth with the floating 3D book — first thing seen on mobile */}
        <div className="mx-auto w-full max-w-[300px] sm:max-w-[340px]">
          <div className="pl-arch relative mx-auto flex items-end justify-center border border-[#E2DBCB] px-10 pb-0 pt-10 sm:pt-14" style={{background:'linear-gradient(180deg,#EFE9DB 0%,#EFE9DB 45%,#F7F5F0 100%)'}}>
            <div
              className="pointer-events-none absolute inset-3 border border-navy/10 pl-arch-inner"
              aria-hidden="true"
            />
            <div className="pl-book-stage relative w-full max-w-[168px] sm:max-w-[200px]">
              <Link
                href={href as any}
                className="block"
                aria-label={book ? `${title} by ${author}` : 'Browse the catalogue'}
              >
                <div className="pl-book pl-book-float">
                  <div className="pl-book-cover relative aspect-[2/3] w-full bg-[#FDFBF6]">
                    {book?.coverUrl ? (
                      <Image
                        src={book.coverUrl}
                        alt={`${title} cover`}
                        fill
                        priority
                        sizes="(max-width: 640px) 168px, 200px"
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
            </div>
          </div>
          <div className="h-2 bg-terracotta" aria-hidden="true" />
          {book && (
            <p className="mt-3 text-center text-sm text-charcoal/60">
              <span className="font-semibold text-navy">{title}</span>
              {author ? <> · {author}</> : null}
              {' · '}
              <span className="font-bold text-terracotta">
                ₦{effectivePrice(book).toLocaleString()}
              </span>
            </p>
          )}
          {/* Mobile CTA directly under the arch */}
          <div className="mt-5 flex flex-col gap-3 sm:hidden">
            <Link href="/catalog" className="pl-btn pl-btn-navy w-full">
              Browse books
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M5 12h14M12 5l7 7-7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            <p className="text-sm leading-relaxed text-charcoal/60">
              Christian, motivational, leadership and business books, chosen by
              hand in Port Harcourt and delivered anywhere in Nigeria.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
