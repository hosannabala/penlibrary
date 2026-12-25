'use client'
import Link from 'next/link'
import Image from 'next/image'
import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import { supabase } from '../lib/supabase'
import type { SiteSettings } from '../lib/settings'

function NGN(n: number) { return `₦${n.toLocaleString()}` }

const NAV_LINKS = [
  { label: 'Best Sellers', href: '/catalog?sort=bestseller' },
  { label: 'Events', href: '/events' },
  { label: 'About Us', href: '/about' },
  { label: 'Consulting', href: '/consulting' },
]

const CLUB_ITEMS = [
  { label: 'Book Club', href: '/club' },
  { label: 'Events', href: '/events' },
]

function Dropdown({ label, items }: { label: string; items: { label: string; href: string }[] }) {
  return (
    <div className="relative group">
      <button className="flex items-center gap-1 px-4 py-3.5 text-[11px] font-bold tracking-[0.15em] uppercase text-charcoal/60 hover:text-[#F07A22] transition-colors">
        {label}
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="hidden group-hover:block absolute top-full left-0 z-50 bg-white border border-[#EBEBEB] shadow-xl min-w-[180px] py-1">
        {items.map(item => (
          <Link
            key={item.href}
            href={item.href as any}
            className="block px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal/60 hover:text-[#F07A22] hover:bg-[#FAFAFA] transition-colors whitespace-nowrap"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  )
}

export default function NavBar({ settings }: { settings: SiteSettings }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [catalogItems, setCatalogItems] = useState<{ label: string; href: string }[]>([
    { label: 'All Books', href: '/catalog' },
  ])
  const { items } = useCart()
  const { user, loading: authLoading, loginWithGoogle, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    supabase.from('categories').select('name').order('name').then(({ data }) => {
      if (data?.length) {
        setCatalogItems([
          { label: 'All Books', href: '/catalog' },
          ...data.map(c => ({ label: c.name, href: `/catalog?category=${encodeURIComponent(c.name)}` })),
        ])
      }
    })
  }, [])

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    const q = searchQuery.trim()
    if (!q) return
    router.push(`/catalog?q=${encodeURIComponent(q)}`)
    setSearchQuery('')
    setMobileOpen(false)
  }

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0)
  const cartTotal = items.reduce((sum, i) => {
    const price = typeof i.book.salePrice === 'number' && i.book.salePrice > 0 && i.book.salePrice < i.book.price
      ? i.book.salePrice : i.book.price
    return sum + price * i.quantity
  }, 0)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <>
      {/* Top info bar — slim, navy */}
      {(settings.announcement_bar || settings.email || settings.phone || settings.instagram_url) && (
      <div
        className="hidden w-full items-center justify-between px-6 py-2 text-[11px] md:flex"
        style={{ backgroundColor: '#1E3777' }}
      >
        <span className="text-white/55 tracking-wide">
          {settings.announcement_bar}
        </span>
        <div className="flex items-center gap-5 text-white/50">
          <a href={`mailto:${settings.email}`} className="hover:text-white transition-colors">
            {settings.email}
          </a>
          {settings.phone && (
            <>
              <span className="w-px h-3 bg-white/20" />
              <a href={`tel:+${settings.phone}`} className="hover:text-white transition-colors">
                +{settings.phone}
              </a>
            </>
          )}
          {settings.instagram_url && (
            <>
              <span className="w-px h-3 bg-white/20" />
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white transition-colors"
              >
                Instagram
              </a>
            </>
          )}
        </div>
      </div>
      )}

      {/* Announcement — mobile */}
      {settings.announcement_bar && (
        <div className="bg-navy px-4 py-2 text-center text-[11px] leading-relaxed text-white/70 md:hidden">
          {settings.announcement_bar}
        </div>
      )}

      {/* Sticky header */}
      <header
        className={`sticky top-0 z-50 bg-cream/95 backdrop-blur transition-shadow duration-200 ${
          scrolled ? 'shadow-[0_2px_20px_rgba(30,55,119,0.10)]' : 'border-b border-beige'
        }`}
      >
        {/* Logo · Search · Actions */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-5 h-[68px]">

          {/* Logo */}
          <Link href="/" className="shrink-0 flex items-center">
            <Image
              src="/logo.png"
              alt="Pen Library Services"
              width={120}
              height={46}
              className="h-11 w-auto object-contain"
              priority
            />
          </Link>

          {/* Search */}
          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-lg mx-auto">
            <div className="flex w-full border border-[#EBEBEB] focus-within:border-charcoal/40 transition-colors">
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search by title or author..."
                className="flex-1 px-4 py-2.5 text-sm bg-transparent focus:outline-none text-charcoal placeholder:text-charcoal/30"
              />
              <button
                type="submit"
                aria-label="Search"
                className="px-4 py-2.5 text-white shrink-0 transition-opacity hover:opacity-90"
                style={{ backgroundColor: '#F07A22' }}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2.5" />
                  <path d="m21 21-4.35-4.35" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </form>

          {/* Auth + Cart */}
          <div className="flex items-center gap-3 shrink-0 ml-auto md:ml-0">

            {/* Auth — desktop */}
            {!authLoading && (
              <div className="hidden md:flex items-center gap-3">
                {user ? (
                  <>
                    {user.photoURL && (
                      <Image
                        src={user.photoURL}
                        alt={user.displayName ?? 'Avatar'}
                        width={30}
                        height={30}
                        className="rounded-full border border-[#EBEBEB]"
                      />
                    )}
                    <Link
                      href="/dashboard"
                      className="text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal/60 hover:text-charcoal transition-colors"
                    >
                      My Account
                    </Link>
                    <button
                      onClick={logout}
                      className="text-[11px] font-bold uppercase tracking-[0.12em] text-charcoal/35 hover:text-charcoal transition-colors"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <button
                    onClick={loginWithGoogle}
                    title="Sign in to track orders and save wishlist. Guest checkout is also available."
                    aria-label="Sign in to track orders and save wishlist. Guest checkout is also available."
                    className="flex items-center gap-2 rounded-none text-[11px] font-bold uppercase tracking-[0.12em] text-white px-5 py-2.5 transition-opacity hover:opacity-90"
                    style={{ backgroundColor: '#1E3777' }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    Sign In
                  </button>
                )}
              </div>
            )}

            <span className="hidden md:block w-px h-6 bg-[#EBEBEB]" />

            {/* Cart */}
            <Link
              href="/cart"
              aria-label="View cart"
              className="flex items-center gap-2.5 px-3 py-2 transition-colors group"
            >
              <div className="relative">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-charcoal group-hover:text-[#F07A22] transition-colors"
                >
                  <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
                {totalItems > 0 && (
                  <span
                    className="absolute -top-2 -right-2 text-white text-[9px] w-[18px] h-[18px] rounded-full flex items-center justify-center font-bold"
                    style={{ backgroundColor: '#F07A22' }}
                  >
                    {totalItems}
                  </span>
                )}
              </div>
              <div className="hidden sm:flex flex-col leading-none">
                <span className="text-[9px] uppercase tracking-widest text-charcoal/35 font-semibold">Cart</span>
                <span className="text-[12px] font-bold text-charcoal group-hover:text-[#F07A22] transition-colors">
                  {NGN(cartTotal)}
                </span>
              </div>
            </Link>

            {/* Mobile hamburger */}
            <button
              aria-label="Open menu"
              className="md:hidden p-2"
              onClick={() => setMobileOpen(!mobileOpen)}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                {mobileOpen
                  ? <path d="M18 6L6 18M6 6l12 12" stroke="#2E2E2E" strokeWidth="2" strokeLinecap="round" />
                  : <path d="M4 7h16M4 12h16M4 17h16" stroke="#2E2E2E" strokeWidth="2" strokeLinecap="round" />
                }
              </svg>
            </button>
          </div>
        </div>

        {/* Desktop nav */}
        <nav className="hidden items-center justify-center border-t border-beige md:flex">
          {NAV_LINKS.slice(0, 1).map(l => (
            <Link
              key={l.href}
              href={l.href as any}
              className="px-4 py-3.5 text-[11px] font-bold tracking-[0.15em] uppercase text-charcoal/60 hover:text-[#F07A22] transition-colors"
            >
              {l.label}
            </Link>
          ))}

          <Dropdown label="Catalog" items={catalogItems} />

          {NAV_LINKS.slice(1).map(l => (
            <Link
              key={l.href}
              href={l.href as any}
              className="px-4 py-3.5 text-[11px] font-bold tracking-[0.15em] uppercase text-charcoal/60 hover:text-[#F07A22] transition-colors"
            >
              {l.label}
            </Link>
          ))}

          <Dropdown label="Book Club" items={CLUB_ITEMS} />

          {user && (
            <Link
              href="/dashboard"
              className="px-4 py-3.5 text-[11px] font-bold tracking-[0.15em] uppercase text-charcoal/60 hover:text-[#F07A22] transition-colors"
            >
              My Orders
            </Link>
          )}
        </nav>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="max-h-[calc(100dvh-68px)] overflow-y-auto border-t border-beige bg-cream md:hidden">
            <div className="px-4 pt-4 pb-3">
              <form
                onSubmit={handleSearch}
                className="flex h-11 w-full border border-navy/20 focus-within:border-navy transition-colors"
              >
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search books..."
                  aria-label="Search books"
                  className="min-w-0 flex-1 px-3.5 text-[15px] text-navy placeholder:text-charcoal/40 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Search"
                  className="flex w-11 shrink-0 items-center justify-center bg-terracotta text-white transition-opacity hover:opacity-90"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <circle cx="11" cy="11" r="8" stroke="currentColor" strokeWidth="2.5" />
                    <path d="m21 21-4.35-4.35" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                </button>
              </form>
            </div>

            <nav aria-label="Mobile" className="flex flex-col divide-y divide-[#EBEBEB] border-t border-[#EBEBEB]">
              {[
                { label: 'Best Sellers', href: '/catalog?sort=bestseller' },
                ...catalogItems,
                { label: 'Events', href: '/events' },
                { label: 'Book Club', href: '/club' },
                { label: 'About Us', href: '/about' },
                { label: 'Consulting', href: '/consulting' },
                ...(user ? [{ label: 'My Orders', href: '/dashboard' }] : []),
              ].map(l => {
                const active = !l.href.includes('?') && pathname === l.href
                return (
                  <Link
                    key={l.href}
                    href={l.href as any}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={`flex h-12 items-center justify-between px-4 text-[15px] font-semibold text-navy transition-colors hover:bg-sage/60 active:bg-sage ${
                      active ? 'bg-sage shadow-[inset_4px_0_0_#F07A22]' : ''
                    }`}
                  >
                    <span className="truncate">{l.label}</span>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className={`shrink-0 ${active ? 'text-terracotta' : 'text-charcoal/35'}`}
                    >
                      <path d="m9 6 6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </Link>
                )
              })}
            </nav>

            <div className="border-t border-[#EBEBEB] bg-[#FAFAFA] px-4 py-4">
              {authLoading ? (
                <p className="flex h-11 items-center text-sm text-charcoal/50">Loading account…</p>
              ) : user ? (
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-none bg-navy text-lg font-bold text-white"
                  >
                    {(user.displayName ?? user.email).trim().charAt(0).toUpperCase() || 'P'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-bold leading-tight text-navy">
                      {user.displayName ?? user.email}
                    </p>
                    {user.displayName && (
                      <p className="truncate text-[13px] leading-tight text-charcoal/55">{user.email}</p>
                    )}
                  </div>
                  <button
                    onClick={() => { setMobileOpen(false); logout() }}
                    className="h-10 shrink-0 rounded-none border border-navy/30 px-3 text-sm font-semibold text-navy transition-colors hover:border-navy hover:bg-white"
                  >
                    Sign Out
                  </button>
                </div>
              ) : (
                <>
                  <button
                    onClick={loginWithGoogle}
                    className="h-12 w-full rounded-none bg-navy text-[15px] font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    Sign In with Google
                  </button>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-charcoal/60">
                    Sign in to track orders and save wishlist. Guest checkout is also available.
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </header>
    </>
  )
}
