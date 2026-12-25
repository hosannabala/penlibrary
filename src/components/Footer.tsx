import Link from 'next/link'
import Image from 'next/image'
import type { SiteSettings } from '../lib/settings'

function FootingHeading({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="text-terracotta text-xs font-bold uppercase tracking-widest mb-2.5">
      {children}
    </h4>
  )
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href as any} className="text-white/70 hover:text-white text-[13px] leading-snug transition-colors py-0.5 inline-block break-words">
        {children}
      </Link>
    </li>
  )
}

export default function Footer({ settings }: { settings: SiteSettings }) {
  // Contact details come from admin Settings. The built-in defaults are
  // placeholders, so they are never shown to customers as real contacts.
  const phoneDigits = (settings.phone || '').replace(/\D/g, '')
  const hasRealPhone = phoneDigits.length >= 10 && phoneDigits !== '2348000000000'
  const hasRealEmail = Boolean(settings.email) && settings.email !== 'penlibrary@email.com'

  return (
    <footer style={{ backgroundColor: '#1E3777' }} className="text-white">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-12">
        {/* Brand + contact, one compact block */}
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-start sm:justify-between sm:text-left">
          <div className="min-w-0">
            <Image
              src="/logo.png"
              alt="Pen Library Services"
              width={110}
              height={42}
              className="mx-auto h-auto w-[110px] max-w-full object-contain brightness-0 invert sm:mx-0"
            />
            <p className="font-display mt-3 text-[15px] italic text-white/70">&quot;Knowledge Covers the Earth&quot;</p>
            {settings.address && (
              <p className="text-white/50 text-xs leading-relaxed mt-1 break-words">
                {settings.address}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-center gap-1.5 sm:items-end sm:text-right">
            {hasRealPhone && (
              <a href={`tel:+${phoneDigits}`} className="text-white/70 hover:text-white text-[13px] transition-colors break-all py-0.5">
                +{phoneDigits}
              </a>
            )}
            {hasRealEmail && (
              <a href={`mailto:${settings.email}`} className="text-white/70 hover:text-white text-[13px] transition-colors break-all py-0.5">
                {settings.email}
              </a>
            )}
            {settings.instagram_url && (
              <a
                href={settings.instagram_url}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="inline-flex items-center gap-1.5 text-white/70 hover:text-white text-[13px] transition-colors py-0.5"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" stroke="currentColor" strokeWidth="2" />
                  <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                </svg>
                Instagram
              </a>
            )}
          </div>
        </div>

        {/* Link columns */}
        <div className="mt-9 grid grid-cols-2 gap-x-6 gap-y-8 border-t border-white/10 pt-8 text-center sm:text-left md:grid-cols-3">
          <div className="min-w-0">
            <FootingHeading>Shop</FootingHeading>
            <ul className="space-y-1">
              <FooterLink href="/catalog">All Books</FooterLink>
              <FooterLink href="/catalog?sort=bestseller">Best Sellers</FooterLink>
              <FooterLink href="/dashboard">Request a Book</FooterLink>
            </ul>
          </div>

          <div className="min-w-0">
            <FootingHeading>Community</FootingHeading>
            <ul className="space-y-1">
              <FooterLink href="/club">Book Club</FooterLink>
              <FooterLink href="/events">Events</FooterLink>
              <FooterLink href="/consulting">Consulting</FooterLink>
            </ul>
          </div>

          <div className="min-w-0 col-span-2 md:col-span-1">
            <FootingHeading>Help</FootingHeading>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-1 md:grid-cols-1">
              <FooterLink href="/delivery-returns">Delivery &amp; Returns</FooterLink>
              <FooterLink href="/contact">Contact Us</FooterLink>
              <FooterLink href="/dashboard">My Orders</FooterLink>
              <FooterLink href="/privacy">Privacy Policy</FooterLink>
              <FooterLink href="/terms">Terms &amp; Conditions</FooterLink>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-5 py-4 text-center text-xs text-white/40 sm:px-8 sm:text-left lg:px-12">
          © {new Date().getFullYear()} Pen Library Services. All rights reserved.
        </div>
      </div>
    </footer>
  )
}
