'use server'

import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@/lib/supabase'
import {
  normalizeRequestedItems,
  parseDeliveryConfig,
  priceOrderFromCatalog,
  DELIVERY_ZONE_LABELS,
  type DeliveryMethod,
  type DeliveryZone,
  type PricedBook,
} from '@/lib/pricing'

// The browser sends only book ids + quantities and customer details.
// Any total / item prices / shippingFee in the payload are IGNORED: the
// order is recomputed here from the books table (see src/lib/pricing.ts).
// Delivery fee is server-determined from admin manual-delivery settings
// (site_settings): pickup free, free over the threshold, otherwise the
// zone fee. The client only chooses the zone; never the price.

type CreateOrderInput = {
  /** Legacy field, ignored: identity comes from accessToken, never the client. */
  userId?: string | null
  /** Supabase access token for a signed-in customer, verified server-side. */
  accessToken?: string | null
  items: unknown
  /** Legacy fields, accepted for compatibility and ignored. */
  total?: number
  shippingFee?: number
  customerName: string
  customerEmail: string
  customerPhone: string
  deliveryMethod: DeliveryMethod
  deliveryZone?: DeliveryZone
  shippingAddress: string
  courierName?: string | null
}

export type CreateOrderResult = {
  reference: string
  subtotal: number
  shippingFee: number
  total: number
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_RE = /^\+?[\d\s()-]{7,20}$/

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

async function resolveUserId(accessToken: string | null | undefined): Promise<string | null> {
  // Without a verifiable token the order is a guest order. We never trust a
  // client-supplied userId: it would let anyone attach orders (and XP) to
  // another customer's account.
  if (!accessToken) return null
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) return null
  try {
    const client = createClient(url, anon, { auth: { persistSession: false } })
    const { data: { user }, error } = await client.auth.getUser(accessToken)
    if (error || !user) return null
    return user.id
  } catch {
    return null
  }
}

const BOOK_COLUMNS =
  'id, title, author, price, sale_price, stock, pre_order, cover_url, category, isbn, status'
const BOOK_COLUMNS_LEGACY =
  'id, title, author, price, sale_price, stock, pre_order, cover_url, category'

async function fetchBooks(ids: string[]): Promise<PricedBook[]> {
  const db = createServerClient()
  const first = await db.from('books').select(BOOK_COLUMNS).in('id', ids)
  if (!first.error) return (first.data ?? []) as PricedBook[]
  // Graceful fallback for databases where the isbn/status migration has not
  // run yet: retry without those columns (all books treated as published).
  if (/isbn|status/i.test(first.error.message)) {
    const retry = await db.from('books').select(BOOK_COLUMNS_LEGACY).in('id', ids)
    if (retry.error) throw retry.error
    return (retry.data ?? []) as PricedBook[]
  }
  throw first.error
}

export async function createPendingOrderAction(
  input: CreateOrderInput,
): Promise<CreateOrderResult> {
  const customerName = clean(input.customerName, 120)
  const customerEmail = clean(input.customerEmail, 254).toLowerCase()
  const customerPhone = clean(input.customerPhone, 25)
  const shippingAddress = clean(input.shippingAddress, 500)
  const deliveryMethod = input.deliveryMethod
  const deliveryZone: DeliveryZone = input.deliveryZone === 'nationwide' ? 'nationwide' : 'port_harcourt'
  const courierName = deliveryMethod === 'delivery' ? `Manual delivery — ${DELIVERY_ZONE_LABELS[deliveryZone]}` : null

  if (customerName.length < 2) throw new Error('Please enter your full name.')
  if (!EMAIL_RE.test(customerEmail)) throw new Error('Please enter a valid email address.')
  if (!PHONE_RE.test(customerPhone)) throw new Error('Please enter a valid phone number.')
  if (deliveryMethod !== 'delivery' && deliveryMethod !== 'pickup') {
    throw new Error('Please choose delivery or pickup.')
  }
  if (deliveryMethod === 'delivery' && shippingAddress.length < 10) {
    throw new Error('Please enter your full shipping address.')
  }

  const requested = normalizeRequestedItems(input.items)
  const catalog = await fetchBooks(requested.map(i => i.bookId))
  // Manual delivery fees from admin settings; defaults if unreadable.
  let deliveryConfig = parseDeliveryConfig(null)
  try {
    const { data } = await createServerClient()
      .from('site_settings')
      .select('key, value')
      .in('key', ['delivery_fee_port_harcourt', 'delivery_fee_nationwide', 'free_delivery_threshold'])
    if (data) deliveryConfig = parseDeliveryConfig(Object.fromEntries(data.map(r => [r.key, r.value])))
  } catch { /* defaults */ }
  const priced = priceOrderFromCatalog(requested, catalog, deliveryMethod, deliveryZone, deliveryConfig)
  const userId = await resolveUserId(input.accessToken)

  const reference = `PL_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`
  const db = createServerClient()
  const { error } = await db.from('orders').insert({
    payment_reference: reference,
    user_id: userId,
    items: priced.items,
    total: priced.total,
    status: 'pending',
    payment_status: 'pending',
    customer_name: customerName,
    customer_email: customerEmail,
    customer_phone: customerPhone,
    delivery_method: deliveryMethod,
    address: deliveryMethod === 'pickup' ? shippingAddress || 'Pickup' : shippingAddress,
    shipping_fee: priced.shippingFee,
    courier_name: deliveryMethod === 'delivery' ? courierName : null,
  })
  if (error) throw error

  return {
    reference,
    subtotal: priced.subtotal,
    shippingFee: priced.shippingFee,
    total: priced.total,
  }
}
