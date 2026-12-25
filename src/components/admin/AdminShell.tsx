'use client'

import Image from 'next/image'
import { useEffect, useState, type ReactNode } from 'react'

export type AdminTab =
  | 'analytics'
  | 'books'
  | 'orders'
  | 'categories'
  | 'requests'
  | 'club'
  | 'gallery'
  | 'users'
  | 'admins'
  | 'settings'

type NavItem = { key: AdminTab; label: string; icon: string }

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { key: 'analytics', label: 'Dashboard', icon: 'M4 20V10M10 20V4M16 20v-7M22 20H2' },
    ],
  },
  {
    title: 'Store',
    items: [
      { key: 'books', label: 'Books', icon: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5' },
      { key: 'orders', label: 'Orders', icon: 'M6 2h12v20l-3-2-3 2-3-2-3 2V2zM9 7h6M9 11h6' },
      { key: 'categories', label: 'Categories', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
      { key: 'requests', label: 'Book requests', icon: 'M4 6h16v12H4zM4 7l8 6 8-6' },
    ],
  },
  {
    title: 'Community',
    items: [
      { key: 'club', label: 'Club and events', icon: 'M5 5h14v16H5zM5 10h14M9 3v4M15 3v4' },
      { key: 'gallery', label: 'Gallery', icon: 'M4 5h16v14H4zM4 16l5-5 3 3 4-4 4 4M9 9h.01' },
      { key: 'users', label: 'Users', icon: 'M16 20v-1.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4V20M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM21 20v-1.5a4 4 0 0 0-3-3.87M15.5 4.13a3.5 3.5 0 0 1 0 6.74' },
    ],
  },
  {
    title: 'System',
    items: [
      { key: 'admins', label: 'Admins', icon: 'M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3zM9.5 12l2 2 3.5-4' },
      { key: 'settings', label: 'Settings', icon: 'M4 8h10M18 8h2M4 16h4M12 16h8M14 5v6M8 13v6' },
    ],
  },
]

function NavList({
  active,
  onNavigate,
  counts,
}: {
  active: AdminTab
  onNavigate: (tab: AdminTab) => void
  counts?: Partial<Record<AdminTab, number>>
}) {
  return (
    <nav aria-label="Admin sections" className="space-y-6 px-3 py-4">
      {NAV_GROUPS.map(group => (
        <div key={group.title}>
          <p className="px-3 pb-2 text-xs font-bold uppercase tracking-widest text-white/55">
            {group.title}
          </p>
          <div className="space-y-1">
            {group.items.map(item => {
              const isActive = active === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onNavigate(item.key)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex min-h-[44px] w-full items-center gap-3 rounded-none px-3 text-left text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-terracotta text-white'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={item.icon} />
                  </svg>
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {(counts?.[item.key] ?? 0) > 0 && (
                    <span
                      aria-label={`${counts?.[item.key]} needing attention`}
                      className={`shrink-0 rounded-none px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                        isActive ? 'bg-white text-terracotta' : 'bg-terracotta text-white'
                      }`}
                    >
                      {counts?.[item.key]}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}

function BrandBlock({ email }: { email: string }) {
  return (
    <div className="border-b border-white/10 px-6 py-5">
      {/* Real logo on a white tile: the artwork has a white background and
          navy text, so it must never sit directly on the navy sidebar. */}
      <div className="inline-flex rounded-none bg-white px-2 py-1.5">
        <Image
          src="/logo.png"
          alt="Pen Library Services"
          width={120}
          height={46}
          className="h-11 w-auto object-contain"
          priority
        />
      </div>
      <p className="mt-3 text-base font-bold text-white">Pen Library</p>
      <p className="text-sm text-white/60">Store admin</p>
      {email ? (
        <p className="mt-1 truncate text-xs text-white/60" title={email}>
          {email}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Professional admin shell: grouped sidebar on desktop, one menu button and
 * a drawer on phones. No horizontal tab strip, no duplicate public nav
 * (globals.css hides the storefront chrome while this shell is on screen).
 */
export default function AdminShell({
  active,
  onNavigate,
  email,
  loading,
  onRefresh,
  counts,
  lastUpdated,
  children,
}: {
  active: AdminTab
  onNavigate: (tab: AdminTab) => void
  email: string
  loading: boolean
  onRefresh: () => void
  counts?: Partial<Record<AdminTab, number>>
  lastUpdated?: Date | null
  children: ReactNode
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    if (!drawerOpen) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  function navigate(tab: AdminTab) {
    onNavigate(tab)
    setDrawerOpen(false)
  }

  return (
    <div className="pl-admin-shell flex min-h-screen bg-[#f7f1e6] text-[#2e2e2e]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col overflow-hidden bg-[#16295c] lg:flex">
        <BrandBlock email={email} />
        <div className="min-h-0 flex-1 overflow-y-auto pb-6">
          <NavList active={active} onNavigate={navigate} counts={counts} />
        </div>
        <div className="shrink-0 border-t border-white/10 bg-[#16295c] px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">
          <a
            href="/"
            className="flex min-h-[48px] w-full items-center justify-center rounded-none border border-white/25 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
          >
            View shop
          </a>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="presentation">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 h-full w-full bg-navy/60"
          />
          <div className="absolute inset-y-0 left-0 flex h-dvh max-h-dvh w-72 max-w-[85vw] flex-col overflow-hidden bg-[#16295c] shadow-xl">
            <div className="flex shrink-0 items-start justify-between">
              <div className="flex-1">
                <BrandBlock email={email} />
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="m-3 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-none text-white/60 transition-colors hover:bg-white/10 hover:text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-8">
              <NavList active={active} onNavigate={navigate} counts={counts} />
            </div>
            <div className="shrink-0 border-t border-white/10 bg-[#16295c] px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
              <a
                href="/"
                className="flex min-h-[48px] w-full items-center justify-center rounded-none border border-white/25 px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              >
                View shop
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main column: one container, one left and right edge for every section */}
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-40 bg-[#1b2e63]">
          <div className="mx-auto flex min-h-[72px] w-full max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
            <button type="button" onClick={() => setDrawerOpen(true)} aria-label="Open menu" className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-none border border-[#3b528c] text-white transition-colors hover:bg-white/10 lg:hidden">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
            {/* Sample top bar: compact white logo tile showing the mark only,
                so the title never has to truncate on a phone. */}
            <div className="flex h-11 w-16 shrink-0 items-center overflow-hidden rounded-none bg-white sm:w-auto sm:px-2">
              <Image src="/logo.png" alt="Pen Library Services" width={120} height={46} className="h-9 w-[104px] max-w-none shrink-0 object-contain object-left sm:w-auto" priority />
            </div>
            <div className="min-w-0 flex-1">
              <p className="whitespace-nowrap text-[17px] font-bold leading-tight text-white sm:text-lg">Pen Library</p>
              {/* Email lives in the drawer/sidebar only; showing it here
                  crowded the bar and ran under View shop on mobile. */}
              <p className="whitespace-nowrap text-[13px] leading-tight text-white/60 sm:text-sm">Store admin</p>
            </div>
            {lastUpdated ? <span className="hidden shrink-0 text-xs text-white/50 xl:block" aria-live="polite">Updated {lastUpdated.toLocaleTimeString('en-GB')}</span> : null}
            <button type="button" onClick={onRefresh} disabled={loading} aria-label="Refresh" className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-none border border-[#3b528c] text-white/80 transition-colors hover:bg-white/10 disabled:opacity-50 md:inline-flex">
              <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36M21 4v5h-5" /></svg>
            </button>
            <a href="/" className="inline-flex min-h-[48px] shrink-0 items-center whitespace-nowrap rounded-none border border-[#3b528c] px-3 text-sm font-semibold text-white transition-colors hover:bg-white/10 sm:px-6">View shop</a>
          </div>
        </div>

        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  )
}
