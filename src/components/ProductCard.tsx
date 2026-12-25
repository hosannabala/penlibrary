'use client'
import Link from 'next/link'
import Image from 'next/image'
import type { Book } from '@/lib/types'
import { useCart } from '@/context/CartContext'
import { useSiteSettings } from '@/context/SiteSettingsContext'
import { showStockCountToCustomers } from '@/lib/settings'

function NGN(n: number) {
  return `₦${n.toLocaleString()}`
}

export default function ProductCard({ book, isNew }: { book: Book; isNew?: boolean }) {
  const { addToCart } = useCart()
  const showStockCount = showStockCountToCustomers(useSiteSettings())
  const isSale = typeof book.salePrice === 'number' && book.salePrice > 0 && book.salePrice < book.price
  const displayPrice = isSale ? book.salePrice! : book.price
  const pct = isSale ? Math.round(((book.price - book.salePrice!) / book.price) * 100) : 0
  const isOutOfStock = book.stock === 0 && !book.preOrder
  const isLowStock = !book.preOrder && book.stock > 0 && book.stock <= 5

  function handleAddToCart(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!isOutOfStock) addToCart(book, 1)
  }

  return (
    <Link
      href={`/catalog/${book.id}`}
      className="group flex flex-col border border-beige bg-white p-3 text-center transition-shadow duration-300 hover:shadow-lift sm:p-4"
      aria-label={`${book.title} by ${book.author}`}
    >
      {/* Image */}
      <div className="pl-arch-tile relative mb-4 aspect-[2/3] overflow-hidden bg-cream">
        {book.coverUrl ? (
          <Image
            src={book.coverUrl}
            alt={book.title}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            className="object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#2E2E2E]/10 font-bold text-7xl select-none">
            {book.title?.[0] || 'B'}
          </div>
        )}

        {/* Badge — priority: sale > featured > new */}
        {isSale ? (
          <span className="absolute top-10 left-2 z-20 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide" style={{ backgroundColor: '#F07A22' }}>
            -{pct}%
          </span>
        ) : book.featured ? (
          <span className="absolute top-10 left-2 z-20 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide" style={{ backgroundColor: '#1E3777' }}>
            Featured
          </span>
        ) : isNew ? (
          <span className="absolute top-10 left-2 z-20 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide" style={{ backgroundColor: '#F07A22' }}>
            New
          </span>
        ) : null}

        {isLowStock && (
          <span className="absolute top-10 right-2 z-20 text-white text-[10px] font-bold px-2 py-0.5 uppercase tracking-wide" style={{ backgroundColor: '#1E3777' }}>
            {showStockCount ? `Only ${book.stock} left` : 'In stock'}
          </span>
        )}

        {book.preOrder && (
          <span className="absolute bottom-0 left-0 right-0 z-20 text-center text-white text-[10px] font-bold py-1 uppercase tracking-wide" style={{ backgroundColor: 'rgba(30,55,119,0.88)' }}>
            Pre-order
          </span>
        )}

        {isOutOfStock && (
          <div className="absolute inset-0 z-20 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.45)' }}>
            <span className="text-white text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 bg-black/50">
              Out of Stock
            </span>
          </div>
        )}

      </div>

      {/* Text info */}
      <div className="mt-0.5 flex flex-1 flex-col items-center gap-1">
        <p className="max-w-full truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-charcoal/40">{book.author}</p>
        <p className="font-display line-clamp-2 break-words text-[15px] font-bold leading-snug text-navy transition-colors group-hover:text-terracotta">
          {book.title}
        </p>
        <div className="mt-1.5 flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
          <span className="font-bold text-sm" style={{ color: '#F07A22' }}>{NGN(displayPrice)}</span>
          {isSale && (
            <span className="text-xs line-through text-[#2E2E2E]/30">{NGN(book.price)}</span>
          )}
        </div>
      </div>

      {/* Always-visible Add to Cart button */}
      <button
        onClick={handleAddToCart}
        disabled={isOutOfStock}
        aria-label={isOutOfStock ? `${book.title} is out of stock` : `Add ${book.title} to cart`}
        className="mt-4 min-h-[48px] w-full px-2 py-3 text-[11px] font-bold uppercase tracking-[0.16em] transition-opacity hover:opacity-90 disabled:cursor-not-allowed"
        style={{
          backgroundColor: isOutOfStock ? '#EBEBEB' : '#1E3777',
          color: isOutOfStock ? '#2E2E2E99' : 'white',
        }}
      >
        {isOutOfStock ? 'Out of Stock' : 'Add to Cart'}
      </button>
    </Link>
  )
}
