'use client'
import { useEffect, useMemo, useState } from 'react'
import ProductCard from './ProductCard'
import { getAllBooks } from '@/lib/db'
import type { Book } from '@/lib/types'
import Link from 'next/link'
import type { Route } from 'next'

function SectionHeading({
  eyebrow,
  title,
  href,
}: {
  eyebrow: string
  title: string
  href?: Route
}) {
  return (
    <div className="mb-8 text-center">
      <p className="pl-eyebrow">{eyebrow}</p>
      <h2 className="font-display mt-3 text-3xl font-bold text-navy sm:text-4xl">{title}</h2>
      {href && (
        <Link
          href={href}
          className="mt-3 inline-block py-1 text-sm font-semibold text-terracotta hover:underline"
        >
          View all →
        </Link>
      )}
    </div>
  )
}

function BookGrid({ items, isNew }: { items: Book[]; isNew?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">
      {items.map(b => (
        <ProductCard key={b.id} book={b} isNew={isNew} />
      ))}
    </div>
  )
}

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4" aria-hidden="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex animate-pulse flex-col gap-2">
          <div className="aspect-[2/3] w-full bg-beige" />
          <div className="h-3 w-1/2 bg-beige" />
          <div className="h-4 w-3/4 bg-beige" />
          <div className="mt-1 h-11 w-full bg-beige" />
        </div>
      ))}
    </div>
  )
}

export default function HomeShowcase({ initialBooks = [] }: { initialBooks?: Book[] }) {
  const [books, setBooks] = useState<Book[]>(initialBooks)
  const [loading, setLoading] = useState(initialBooks.length === 0)

  useEffect(() => {
    // The homepage already fetched the shelf on the server; only fetch here
    // when that came back empty (for example before books are stocked).
    if (initialBooks.length > 0) return
    let cancelled = false
    getAllBooks()
      .then(data => {
        if (!cancelled) setBooks(data)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialBooks])

  // One curated shelf: featured first, then best sellers, then the newest
  // arrivals, without showing the same book twice.
  const curated = useMemo(() => {
    const seen = new Set<string>()
    const shelf: Book[] = []
    const newest = [...books].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    for (const book of [
      ...books.filter(b => b.featured),
      ...books.filter(b => b.bestSeller),
      ...newest,
    ]) {
      if (seen.has(book.id)) continue
      seen.add(book.id)
      shelf.push(book)
      if (shelf.length >= 8) break
    }
    return shelf
  }, [books])

  const deals = useMemo(
    () =>
      books
        .filter(b => typeof b.salePrice === 'number' && b.salePrice > 0 && b.salePrice < b.price)
        .slice(0, 4),
    [books],
  )
  const preOrders = useMemo(() => books.filter(b => b.preOrder).slice(0, 4), [books])

  if (loading) {
    return (
      <section className="py-16 sm:py-20" aria-label="Loading books">
        <SectionHeading eyebrow="From the shelf" title="Books we recommend" />
        <SkeletonGrid />
      </section>
    )
  }

  if (books.length === 0) {
    return (
      <section className="py-16 sm:py-20">
        <div className="border border-beige bg-white px-6 py-14 text-center">
          <p className="pl-eyebrow">From the shelf</p>
          <h2 className="font-display mt-3 text-3xl font-bold text-navy">
            No books to show just yet
          </h2>
          <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-charcoal/60">
            The shelves are being stocked. Browse the catalogue, or request the
            book you are looking for and we will hunt it down.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/catalog" className="pl-btn pl-btn-primary">
              Browse Catalogue
            </Link>
            <Link href="/dashboard" className="pl-btn pl-btn-navy">
              Request a Book
            </Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="py-16 sm:py-20">
        <SectionHeading eyebrow="From the shelf" title="Books we recommend" href="/catalog" />
        <BookGrid items={curated} />
      </section>

      {deals.length > 0 && (
        <section className="border-t border-beige py-16 sm:py-20">
          <SectionHeading eyebrow="For a little less" title="Deals" href="/catalog?sort=deals" />
          <BookGrid items={deals} />
        </section>
      )}

      {preOrders.length > 0 && (
        <section className="border-t border-beige py-16 sm:py-20">
          <SectionHeading
            eyebrow="Coming soon"
            title="Available on pre-order"
            href="/catalog?preorder=true"
          />
          <BookGrid items={preOrders} isNew />
        </section>
      )}
    </>
  )
}
