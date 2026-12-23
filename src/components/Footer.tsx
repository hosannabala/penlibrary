import Link from 'next/link'
import Image from 'next/image'
import type { SiteSettings } from '../lib/settings'

function FootingHeading({ children }: { children: React.ReactNode }) {
  return (
    <h4 className="text-terracotta text-xs font-bold uppercase tracking-widest mb-4">
      {children}
    </h4>
  )
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href as any} className="text-white/70 hover:text-white text-sm transition-colors py-1 inline-block break-words">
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
  const whatsappUrl = hasRealPhone
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent('Hello Pen Library, I have a question.')}`
    : ''

  return (
    <footer style={{ backgroundColor: '#1E3777' }} className="text-white">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-14">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-10">

          {/* Col 1 — Brand + contact */}
          <div className="col-span-2 md:col-span-1 min-w-0">
            <div className="flex items-center gap-2 mb-3">
              {/* White logo on the navy footer */}
              <Image
                src="/logo.png"
                alt="Pen Library Services"
                width={110}
                height={42}
                className="h-auto w-[110px] max-w-full object-contain brightness-0 invert"
              />
            </div>
            <p className="italic text-white/60 text-sm mb-3">&quot;Knowledge Covers the Earth&quot;</p>
            {settings.address && (
              <p className="text-white/60 text-xs leading-relaxed mb-4 break-words">
                {settings.address}
              </p>
            )}
            <div className="flex flex-col items-start gap-3">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 bg-terracotta px-4 py-2.5 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:bg-terracotta/90 rounded-none"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
                  </svg>
                  Chat on WhatsApp
                </a>
              )}
              {hasRealPhone && (
                <a href={`tel:+${phoneDigits}`} className="text-white/60 hover:text-white text-xs transition-colors break-all">
                  +{phoneDigits}
                </a>
              )}
              {hasRealEmail && (
                <a href={`mailto:${settings.email}`} className="text-white/60 hover:text-white text-xs transition-colors break-all">
                  {settings.email}
                </a>
              )}
              {settings.instagram_url && (
                <a
                  href={settings.instagram_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="inline-flex items-center gap-1.5 text-white/60 hover:text-white text-xs transition-colors"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" stroke="currentColor" strokeWidth="2" />
                    <circle cx="12" cy="12" r="5" stroke="currentColor" strokeWidth="2" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                  </svg>
                  Instagram
                </a>
              )}
            </div>
          </div>

          {/* Col 2 — Shop */}
          <div className="min-w-0">
            <FootingHeading>Shop</FootingHeading>
            <ul className="space-y-2.5">
              <FooterLink href="/catalog?sort=newest">New Arrivals</FooterLink>
              <FooterLink href="/catalog?sort=bestseller">Best Sellers</FooterLink>
              <FooterLink href="/catalog?sort=deals">Deals</FooterLink>
              <FooterLink href="/catalog?preorder=true">Pre-orders</FooterLink>
              <FooterLink href="/catalog">All Books</FooterLink>
            </ul>
          </div>

          {/* Col 3 — Community */}
          <div className="min-w-0">
            <FootingHeading>Community</FootingHeading>
            <ul className="space-y-2.5">
              <FooterLink href="/club">Book Club</FooterLink>
              <FooterLink href="/events">Events</FooterLink>
              <FooterLink href="/consulting">Consulting</FooterLink>
              <FooterLink href="/dashboard">My Orders</FooterLink>
            </ul>
          </div>

          {/* Col 4 — Help */}
          <div className="min-w-0">
            <FootingHeading>Help</FootingHeading>
            <ul className="space-y-2.5">
              <FooterLink href="/delivery-returns">Delivery &amp; Returns</FooterLink>
              <FooterLink href="/contact">Contact Us</FooterLink>
              <FooterLink href="/about">About Us</FooterLink>
              <FooterLink href="/dashboard">Track Order</FooterLink>
              <FooterLink href="/club#request">Request a Book</FooterLink>
              <FooterLink href="/privacy">Privacy Policy</FooterLink>
              <FooterLink href="/terms">Terms &amp; Conditions</FooterLink>
            </ul>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-4 text-center text-white/40 text-xs">
          © {new Date().getFullYear()} Pen Library Services. All rights reserved.
        </div>
      </div>
    </footer>
  )
}
