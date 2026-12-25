'use server'

import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@/lib/supabase'
import {
  normalizeGiftDetails,
  normalizeRequestedItems,
  parseDeliveryConfig,
  parseGiftWrappingFee,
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
  /** Gift ordering: flags + receiver details only. Any wrapping fee sent by
   *  the client is ignored; the fee comes from site_settings server-side. */
  isGift?: boolean
  giftReceiverName?: string
  giftReceiverPhone?: string
  giftMessage?: string
  giftWrapping?: boolean
}

export type CreateOrderResult = {
  reference: string
  subtotal: number
  shippingFee: number
  giftWrappingFee: number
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

  // Throws a customer-safe message when a gift has no receiver name/phone.
  const gift = normalizeGiftDetails(input)

  const requested = normalizeRequestedItems(input.items)
  const catalog = await fetchBooks(requested.map(i => i.bookId))
  // Manual delivery fees from admin settings; defaults if unreadable.
  let deliveryConfig = parseDeliveryConfig(null)
  let wrappingFee = 0
  try {
    const { data } = await createServerClient()
      .from('site_settings')
      .select('key, value')
      .in('key', ['delivery_fee_port_harcourt', 'delivery_fee_nationwide', 'free_delivery_threshold', 'gift_wrapping_fee'])
    if (data) {
      const settingsMap = Object.fromEntries(data.map(r => [r.key, r.value]))
      deliveryConfig = parseDeliveryConfig(settingsMap)
      wrappingFee = parseGiftWrappingFee(settingsMap)
    }
  } catch { /* defaults: manual delivery fees, free gift wrapping */ }
  const priced = priceOrderFromCatalog(requested, catalog, deliveryMethod, deliveryZone, deliveryConfig, {
    isGift: gift.isGift,
    giftWrapping: gift.giftWrapping,
    wrappingFee,
  })
  const userId = await resolveUserId(input.accessToken)

  const reference = `PL_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`
  const db = createServerClient()
  const baseRow = {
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
    // For a gift delivery this is the receiver's address (checkout labels it
    // that way); the buyer stays in customer_* above.
    address: deliveryMethod === 'pickup' ? shippingAddress || 'Pickup' : shippingAddress,
    shipping_fee: priced.shippingFee,
    courier_name: deliveryMethod === 'delivery' ? courierName : null,
  }
  // Gift columns are only sent for gift orders, so ordinary checkout is
  // untouched on a database that has not run the gift migration yet.
  const orderRow: Record<string, unknown> = gift.isGift
    ? {
        ...baseRow,
        is_gift: true,
        gift_receiver_name: gift.receiverName,
        gift_receiver_phone: gift.receiverPhone,
        gift_message: gift.message || null,
        gift_wrapping: gift.giftWrapping,
        gift_wrapping_fee: priced.giftWrappingFee,
      }
    : baseRow
  const { error } = await db.from('orders').insert(orderRow)
  if (error) {
    // Pre-migration database (supabase/migration-2026-12-25-gift-orders.sql
    // not run): the gift columns do not exist yet. Never lose a paid gift
    // order over that — retry without them and keep every gift detail in
    // courier_name, which admin and the Telegram alert read back. The total
    // already includes the wrapping fee, so payment still matches.
    const missingGiftColumns =
      gift.isGift && /is_gift|gift_/i.test(error.message ?? '') &&
      /column|schema cache|does not exist/i.test(error.message ?? '')
    if (!missingGiftColumns) throw error
    const giftNote = [
      `GIFT for ${gift.receiverName} (${gift.receiverPhone})`,
      gift.giftWrapping ? `wrap it${priced.giftWrappingFee > 0 ? ` (wrapping fee ₦${priced.giftWrappingFee.toLocaleString()} paid)` : ''}` : 'no wrapping',
      'hide the price',
      gift.message ? `message: "${gift.message}"` : '',
    ].filter(Boolean).join(' · ')
    const retry = await db.from('orders').insert({
      ...baseRow,
      courier_name: [baseRow.courier_name, giftNote].filter(Boolean).join(' — ').slice(0, 1000),
    })
    if (retry.error) throw retry.error
    console.error('[orders] gift columns missing (migration pending); gift details kept in courier_name for', reference)
  }

  return {
    reference,
    subtotal: priced.subtotal,
    shippingFee: priced.shippingFee,
    giftWrappingFee: priced.giftWrappingFee,
    total: priced.total,
  }
}
