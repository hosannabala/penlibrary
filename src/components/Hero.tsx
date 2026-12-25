'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import type { Book } from '@/lib/types'
import { effectivePrice } from '@/lib/pricing'

// Approved sample hero: warm cream room, centred serif promise, one 3D book
// standing on an arched plinth, visible in the first mobile viewport. The
// book now rotates through real catalogue covers (featured and best sellers
// first, chosen on the server). Tapping the cover or its title opens that
// book's page. Rotation pauses on hover, keyboard focus and touch, and
// never auto-advances for visitors who prefer reduced motion; the sharp
// bars under the caption let anyone step through the books by hand.

const ROTATE_MS = 4500

function StyledCover({ title, author, note }: { title: string; author: string; note: string }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-between bg-[#FDFBF6] px-5 py-7 text-center">
      <div>
        <p className="text-[9px] font-bold uppercase tracking-[0.3em] text-terracotta">
          Pen Library pick
        </p>
        <p className="font-display mt-4 break-words text-[1.65rem] font-bold uppercase leading-[1.08] text-navy">
          {title}
        </p>
        <span className="mx-auto mt-4 block h-0.5 w-10 bg-terracotta" aria-hidden="true" />
        <p className="mt-4 text-[11px] leading-relaxed text-charcoal/55">{note}</p>
      </div>
      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-charcoal/70">
        {author}
      </p>
    </div>
  )
}

export default function Hero({
  books = [],
  book = null,
}: {
  /** Real catalogue books with uploaded covers, in rotation order. */
  books?: Book[]
  /** Fallback single book when no cover has been uploaded yet. */
  book?: Book | null
}) {
  const slides = useMemo(() => {
    const seen = new Set<string>()
    const withCovers = books.filter(b => {
      if (!b.coverUrl || seen.has(b.id)) return false
      seen.add(b.id)
      return true
    })
    if (withCovers.length > 0) return withCovers
    return book ? [book] : []
  }, [books, book])

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    if (index >= slides.length) setIndex(0)
  }, [index, slides.length])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (slides.length < 2 || paused || reducedMotion) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      setIndex(i => (i + 1) % slides.length)
    }, ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [slides.length, paused, reducedMotion, index])

  const current = slides[index] ?? null
  const title = current?.title ?? 'Pen Library'
  const author = current?.author ?? 'Port Harcourt'
  const href = current ? `/catalog/${current.id}` : '/catalog'
  const onSale =
    current != null &&
    typeof current.salePrice === 'number' &&
    current.salePrice > 0 &&
    current.salePrice < current.price

  const pause = () => setPaused(true)
  const resume = () => setPaused(false)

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

        {/* Arched plinth with the rotating 3D book, first thing seen on mobile */}
        <div
          className="mx-auto w-full min-w-0 max-w-[300px] sm:max-w-[340px]"
          role="region"
          aria-roledescription="carousel"
          aria-label="Books from our shelves"
          onMouseEnter={pause}
          onMouseLeave={resume}
          onFocus={pause}
          onBlur={e => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) resume()
          }}
          onTouchStart={pause}
          onTouchEnd={resume}
          onTouchCancel={resume}
        >
          <div className="pl-arch relative mx-auto flex items-end justify-center border border-[#E2DBCB] px-10 pb-0 pt-10 sm:pt-14" style={{ background: 'linear-gradient(180deg,#EFE9DB 0%,#EFE9DB 45%,#F7F5F0 100%)' }}>
            <div
              className="pointer-events-none absolute inset-3 border border-navy/10 pl-arch-inner"
              aria-hidden="true"
            />
            <div className="pl-book-stage relative w-full max-w-[168px] sm:max-w-[200px]">
              <Link
                href={href as any}
                className="block"
                aria-label={current ? `${title} by ${author}` : 'Browse the catalogue'}
              >
                <div className={`pl-book ${reducedMotion ? '' : 'pl-book-float'}`}>
                  <div className="pl-book-cover relative aspect-[2/3] w-full bg-[#FDFBF6]">
                    {slides.length > 0 ? (
                      slides.map((slide, i) => (
                        <div
                          key={slide.id}
                          aria-hidden={i !== index}
                          className={`absolute inset-0 transition-opacity duration-700 ${
                            i === index ? 'opacity-100' : 'pointer-events-none opacity-0'
                          }`}
                        >
                          {slide.coverUrl ? (
                            <Image
                              src={slide.coverUrl}
                              alt={i === index ? `${slide.title} cover` : ''}
                              fill
                              priority={i === 0}
                              sizes="(max-width: 640px) 168px, 200px"
                              className="object-cover"
                            />
                          ) : (
                            <StyledCover
                              title={slide.title}
                              author={slide.author}
                              note={slide.category || 'From our shelves'}
                            />
                          )}
                        </div>
                      ))
                    ) : (
                      <StyledCover title={title} author={author} note="Books chosen by hand" />
                    )}
                  </div>
                  <div className="pl-book-pages" aria-hidden="true" />
                </div>
                <div className="pl-book-shadow" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="h-2 bg-terracotta" aria-hidden="true" />
          {current && (
            <p key={current.id} className="pl-hero-caption mt-3 break-words text-center text-sm text-charcoal/60">
              <Link href={href as any} className="font-semibold text-navy hover:text-terracotta">
                {title}
              </Link>
              {author ? <> · {author}</> : null}
              {' · '}
              <span className="font-bold text-terracotta">
                ₦{effectivePrice(current).toLocaleString()}
              </span>
              {onSale && (
                <span className="ml-2 text-charcoal/40 line-through">
                  ₦{current.price.toLocaleString()}
                </span>
              )}
            </p>
          )}
          {slides.length > 1 && (
            <div className="mt-2 flex items-center justify-center" aria-label="Choose a book">
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Show ${slide.title}`}
                  aria-current={i === index ? 'true' : undefined}
                  className="flex min-h-[44px] items-center px-1.5"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-1 transition-all duration-300 ${
                      i === index ? 'w-8 bg-terracotta' : 'w-4 bg-navy/25'
                    }`}
                  />
                </button>
              ))}
            </div>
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
