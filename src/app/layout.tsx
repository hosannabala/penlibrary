import './globals.css'
import type { Metadata } from 'next'
import { Poppins } from 'next/font/google'
import SiteChrome from '../components/SiteChrome'
import { AuthProvider } from '../context/AuthContext'
import { CartProvider } from '../context/CartContext'
import { SiteSettingsProvider } from '../context/SiteSettingsContext'
import { getSettings } from '../lib/settings'

const poppins = Poppins({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  display: 'swap',
})

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://penlibrary.vercel.app'
const socialTitle = 'Pen Library Services — Books that build you.'
const socialDescription =
  'Christian, motivational, leadership and business books, delivered across Nigeria.'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'Pen Library Services',
    template: '%s | Pen Library Services',
  },
  description: 'Rekindling the reading culture. Browse, buy, and grow through books — delivered across Nigeria.',
  manifest: '/manifest.json',
  icons: {
    icon: [{ url: '/logo.png', type: 'image/png', sizes: 'any' }],
    apple: [{ url: '/logo.png', type: 'image/png' }],
    shortcut: [{ url: '/logo.png', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_NG',
    url: siteUrl,
    siteName: 'Pen Library Services',
    title: socialTitle,
    description: socialDescription,
    // Image comes from src/app/opengraph-image.tsx (file convention)
  },
  twitter: {
    card: 'summary_large_image',
    title: socialTitle,
    description: socialDescription,
    // Image comes from src/app/twitter-image.tsx (file convention)
  },
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const settings = await getSettings()

  return (
    <html lang="en">
      <body className={`${poppins.className} flex flex-col min-h-screen`}>
        <AuthProvider>
          <CartProvider>
            <SiteSettingsProvider settings={settings}>
              <SiteChrome settings={settings}>{children}</SiteChrome>
            </SiteSettingsProvider>
          </CartProvider>
        </AuthProvider>
      </body>
    </html>
  )
}
