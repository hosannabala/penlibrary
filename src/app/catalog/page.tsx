'use client'

import { useEffect, useState, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { getAllBooks, getAllCategories } from '../../lib/db'
import type { Book, Category } from '../../lib/types'
import ProductCard from '@/components/ProductCard'

type Sort = 'latest' | 'price-asc' | 'price-desc'

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-8" aria-busy="true" aria-label="Loading books">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="flex flex-col gap-2 animate-pulse">
          <div className="aspect-[2/3] bg-beige w-full" />
          <div className="h-3 bg-beige w-1/2" />
          <div className="h-4 bg-beige w-3/4" />
          <div className="h-4 bg-beige w-1/3" />
          <div className="h-10 bg-beige w-full mt-1" />
        </div>
      ))}
    </div>
  )
}

function CatalogContent() {
  const [books, setBooks] = useState<Book[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [sort, setSort] = useState<Sort>('latest')
  const searchParams = useSearchParams()
  const urlQuery = searchParams.get('q')?.trim() ?? ''
  const urlCategory = searchParams.get('category')?.trim() ?? ''
  const urlSort = searchParams.get('sort') ?? ''          // newest | bestseller | deals
  const preorder = searchParams.get('preorder') === 'true'

  // In-page search + category, seeded from (and re-synced to) the URL so
  // nav/footer links into /catalog?q=… or ?category=… keep working.
  const [search, setSearch] = useState(urlQuery)
  const [category, setCategory] = useState(urlCategory)
  useEffect(() => { setSearch(urlQuery) }, [urlQuery])
  useEffect(() => { setCategory(urlCategory) }, [urlCategory])

  useEffect(() => {
    Promise.allSettled([getAllBooks(), getAllCategories()])
      .then(([booksRes, catsRes]) => {
        if (booksRes.status === 'fulfilled') setBooks(booksRes.value)
        if (catsRes.status === 'fulfilled') setCategories(catsRes.value)
        setLoading(false)
      })
  }, [])

  const query = search.toLowerCase().trim()
  const activeCategory = category.toLowerCase().trim()
  const hasFilters = Boolean(query || activeCategory || sort !== 'latest')

  function clearFilters() {
    setSearch('')
    setCategory('')
    setSort('latest')
  }

  const filtered = useMemo(() => {
    let list = [...books]

    // URL-driven collections (from footer / nav / home links)
    if (preorder) {
      list = list.filter(b => b.preOrder)
    } else if (urlSort === 'bestseller') {
      list = list.filter(b => b.bestSeller)
    } else if (urlSort === 'deals') {
      list = list.filter(b => typeof b.salePrice === 'number' && b.salePrice > 0 && b.salePrice < b.price)
    }

    // Search / category
    if (query) {
      list = list.filter(b =>
        b.title.toLowerCase().includes(query) ||
        b.author.toLowerCase().includes(query) ||
        b.category.toLowerCase().includes(query) ||
        (b.isbn ?? '').toLowerCase().includes(query)
      )
    }
    if (activeCategory) {
      list = list.filter(b => b.category.toLowerCase().includes(activeCategory))
    }

    // Client sort
    const eff = (b: Book) =>
      typeof b.salePrice === 'number' && b.salePrice > 0 && b.salePrice < b.price ? b.salePrice : b.price
    if (sort === 'price-asc') return list.sort((a, b) => eff(a) - eff(b))
    if (sort === 'price-desc') return list.sort((a, b) => eff(b) - eff(a))
    // Default: newest first
    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
  }, [books, sort, query, activeCategory, urlSort, preorder])

  const heading = query
    ? `Results for "${search.trim()}"`
    : preorder
    ? 'Pre-orders'
    : urlSort === 'bestseller'
    ? 'Best Sellers'
    : urlSort === 'deals'
    ? 'Deals'
    : urlSort === 'newest'
    ? 'New Arrivals'
    : category
    ? category
    : 'All Books'

  const pillClass = (active: boolean) =>
    `shrink-0 px-4 py-2 min-h-[40px] text-sm font-medium border transition-colors whitespace-nowrap ${
      active
        ? 'bg-terracotta text-white border-terracotta'
        : 'border-charcoal/20 text-charcoal/60 hover:border-terracotta hover:text-terracotta bg-white'
    }`

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Search */}
      <div className="relative mb-4">
        <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal/35 pointer-events-none" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
        <input
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by title, author or category"
          aria-label="Search books by title, author or category"
          className="w-full border border-charcoal/15 bg-white pl-11 pr-11 py-3 text-sm text-charcoal placeholder:text-charcoal/40 focus:outline-none focus:border-terracotta"
        />
        {search && (
          <button
            onClick={() => setSearch('')}
            aria-label="Clear search"
            className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-charcoal/45 hover:text-terracotta text-lg"
          >
            ×
          </button>
        )}
      </div>

      {/* Category filter pills */}
      {categories.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-3 mb-4 scrollbar-hide -mx-4 px-4 sm:mx-0 sm:px-0">
          <button onClick={() => setCategory('')} className={pillClass(!activeCategory)} aria-pressed={!activeCategory}>
            All Books
          </button>
          {categories.map(cat => {
            const active = activeCategory === cat.name.toLowerCase()
            return (
              <button
                key={cat.id}
                onClick={() => setCategory(active ? '' : cat.name)}
                className={pillClass(active)}
                aria-pressed={active}
              >
                {cat.name}
              </button>
            )
          })}
        </div>
      )}

      {/* Heading + count + sort */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 mt-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-3 text-xl font-bold uppercase tracking-[0.12em] text-charcoal break-words">
            <span className="w-1 h-6 shrink-0" style={{ backgroundColor: '#F07A22' }} />
            <span className="min-w-0 break-words">{heading}</span>
          </h1>
          {!loading && (
            <p className="text-sm text-charcoal/50 mt-1.5 ml-4" aria-live="polite">
              {filtered.length} {filtered.length === 1 ? 'book' : 'books'}
              {category && !query ? ` in ${category}` : ''}
              {query ? ' found' : ''}
            </p>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-charcoal/60 shrink-0">
          <span className="font-medium">Sort</span>
          <select
            value={sort}
            onChange={e => setSort(e.target.value as Sort)}
            aria-label="Sort books"
            className="border border-charcoal/15 px-3 py-2.5 min-h-[44px] text-sm focus:outline-none focus:border-terracotta text-charcoal bg-white max-w-full"
          >
            <option value="latest">Newest first</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
          </select>
        </label>
      </div>

      {loading ? (
        <SkeletonGrid />
      ) : filtered.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-8">
          {filtered.map(b => (
            <ProductCard key={b.id} book={b} />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 sm:py-24 px-4 border border-beige bg-white">
          <h2 className="text-lg font-bold text-charcoal mb-2">No books found</h2>
          <p className="text-charcoal/55 text-sm max-w-md mx-auto mb-8">
            {query
              ? `Nothing matches "${search.trim()}"${category ? ` in ${category}` : ''} right now. Try a different search, or request the book and we will look for it for you.`
              : preorder
              ? 'No pre-order titles are available right now. Request a book and we will look for it for you.'
              : urlSort === 'deals'
              ? 'No deals are running right now. Request a book and we will look for it for you.'
              : urlSort === 'bestseller'
              ? 'No best sellers are tagged yet. Request a book and we will look for it for you.'
              : category
              ? `No books in ${category} yet. Request a book and we will look for it for you.`
              : 'No books are listed yet. Request a book and we will look for it for you.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/dashboard"
              className="px-6 py-3 text-white text-sm font-bold uppercase tracking-wide hover:opacity-90"
              style={{ backgroundColor: '#1E3777' }}
            >
              Request this book
            </Link>
            {hasFilters ? (
              <button
                onClick={clearFilters}
                className="px-6 py-3 border border-charcoal/20 text-charcoal text-sm font-bold uppercase tracking-wide hover:border-terracotta hover:text-terracotta bg-white"
              >
                Clear filters
              </button>
            ) : (
              <Link
                href="/catalog"
                className="px-6 py-3 border border-charcoal/20 text-charcoal text-sm font-bold uppercase tracking-wide hover:border-terracotta hover:text-terracotta bg-white"
              >
                View all books
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function CatalogPage() {
  return (
    <Suspense fallback={
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <SkeletonGrid />
      </div>
    }>
      <CatalogContent />
    </Suspense>
  )
}
