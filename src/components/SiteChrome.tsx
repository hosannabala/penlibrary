'use client'

import { usePathname } from 'next/navigation'
import NavBar from './NavBar'
import Footer from './Footer'
import type { SiteSettings } from '../lib/settings'

// Storefront chrome (announcement bar, public nav, footer) must not appear
// inside the admin, where it duplicated navigation and broke alignment.
export default function SiteChrome({
  settings,
  children,
}: {
  settings: SiteSettings
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const isAdmin = pathname?.startsWith('/admin')

  if (isAdmin) {
    return <main className="w-full flex-1">{children}</main>
  }

  return (
    <>
      <NavBar settings={settings} />
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full flex-1">{children}</main>
      <Footer settings={settings} />
    </>
  )
}
