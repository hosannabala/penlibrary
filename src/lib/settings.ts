import { createServerClient } from './supabase'

export type SiteSettings = {
  email: string
  phone: string
  address: string
  pickup_address: string
  instagram_url: string
  whatsapp_community_url: string
  whatsapp_group_url: string
  announcement_bar: string
  delivery_fee_port_harcourt: string
  delivery_fee_nationwide: string
  free_delivery_threshold: string
  low_stock_threshold: string
  show_stock_count_to_customers: string
  gift_wrapping_fee: string
}

export const DEFAULT_SETTINGS: SiteSettings = {
  email: 'penlibrary@email.com',
  phone: '2348000000000',
  address: 'Okuru-Ama, Port Harcourt, Rivers State, Nigeria',
  pickup_address: 'Pen Library Services, Port Harcourt, Rivers State',
  instagram_url: 'https://instagram.com/pen_library_services',
  whatsapp_community_url: '',
  whatsapp_group_url: '',
  announcement_bar: 'Free delivery on orders over ₦20,000 · Nationwide shipping across Nigeria',
  delivery_fee_port_harcourt: '2500',
  delivery_fee_nationwide: '2500',
  free_delivery_threshold: '20000',
  low_stock_threshold: '3',
  show_stock_count_to_customers: 'true',
  gift_wrapping_fee: '0',
}

/** Copies at or below this number are marked low stock in admin. */
export function lowStockThreshold(settings: Partial<SiteSettings>): number {
  const n = parseInt(settings.low_stock_threshold ?? '', 10)
  return Number.isFinite(n) && n >= 0 ? n : 3
}

/** Exact copies shown to customers unless the client turns it off. */
export function showStockCountToCustomers(settings: Partial<SiteSettings>): boolean {
  return settings.show_stock_count_to_customers !== 'false'
}

export async function getSettings(): Promise<SiteSettings> {
  try {
    const db = createServerClient()
    const { data, error } = await db.from('site_settings').select('key, value')
    if (error || !data) return DEFAULT_SETTINGS
    const map: Record<string, string> = {}
    for (const row of data) map[row.key] = row.value
    return { ...DEFAULT_SETTINGS, ...map }
  } catch {
    return DEFAULT_SETTINGS
  }
}
