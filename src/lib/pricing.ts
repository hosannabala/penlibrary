// Pure pricing / order-recomputation logic.
//
// This module is the single source of truth for what a customer is charged.
// It has no I/O: the server action fetches book rows from the database and
// passes them here, and anything the browser sent about prices, totals or
// shipping fees is ignored (only book ids + quantities are read).
//
// Delivery fee policy (manual, admin-set in site_settings): pickup is
// free; delivery is free when the books subtotal reaches the configured
// threshold, otherwise the configured zone fee (Port Harcourt / nationwide).
// Defaults below apply when settings are missing. Client-supplied fees are
// never trusted; the server reads the same settings checkout displays.

export const FREE_DELIVERY_THRESHOLD = 20000
export const FLAT_DELIVERY_FEE = 2500
export const MAX_QUANTITY_PER_BOOK = 20
export const MAX_DISTINCT_BOOKS = 50
export const MAX_TOTAL_QUANTITY = 100

export type DeliveryMethod = 'delivery' | 'pickup'
export type DeliveryZone = 'port_harcourt' | 'nationwide'
export type DeliveryConfig = { portHarcourtFee: number; nationwideFee: number; freeThreshold: number }
export const DEFAULT_DELIVERY_CONFIG: DeliveryConfig = {
  portHarcourtFee: FLAT_DELIVERY_FEE,
  nationwideFee: FLAT_DELIVERY_FEE,
  freeThreshold: FREE_DELIVERY_THRESHOLD,
}
export const DELIVERY_ZONE_LABELS: Record<DeliveryZone, string> = {
  port_harcourt: 'Within Port Harcourt',
  nationwide: 'Nationwide (outside Port Harcourt)',
}
function feeValue(v: unknown, fallback: number): number {
  const cleaned = String(v ?? '').replace(/[^0-9.]/g, '')
  if (!cleaned) return fallback
  const n = Number(cleaned)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : fallback
}
/** Parse manual delivery settings (site_settings key/value) with safe defaults. */
export function parseDeliveryConfig(settings?: Record<string, unknown> | null): DeliveryConfig {
  if (!settings) return DEFAULT_DELIVERY_CONFIG
  return {
    portHarcourtFee: feeValue(settings.delivery_fee_port_harcourt, DEFAULT_DELIVERY_CONFIG.portHarcourtFee),
    nationwideFee: feeValue(settings.delivery_fee_nationwide, DEFAULT_DELIVERY_CONFIG.nationwideFee),
    freeThreshold: feeValue(settings.free_delivery_threshold, DEFAULT_DELIVERY_CONFIG.freeThreshold),
  }
}

export type PricedBook = {
  id: string
  title: string
  author?: string | null
  price: number | string
  salePrice?: number | string | null
  sale_price?: number | string | null
  stock?: number | null
  preOrder?: boolean | null
  pre_order?: boolean | null
  status?: string | null
  coverUrl?: string | null
  cover_url?: string | null
  category?: string | null
  isbn?: string | null
}

export type RequestedItem = { bookId: string; quantity: number }

export type OrderLineSnapshot = {
  book: {
    id: string
    title: string
    author: string
    // Effective (charged) unit price, so existing admin/dashboard/email
    // readers that compute book.price * quantity sum to the subtotal.
    price: number
    stock: number
    preOrder: boolean
    coverUrl?: string
    category?: string
    isbn?: string
  }
  quantity: number
  unitPrice: number
  lineTotal: number
}

export type PricedOrder = {
  items: OrderLineSnapshot[]
  subtotal: number
  shippingFee: number
  /** Server-set gift wrapping fee actually charged (0 unless gift + wrapping). */
  giftWrappingFee: number
  total: number
  freeDelivery: boolean
}

/** What the client may ask for. The fee itself never comes from the client. */
export type GiftRequest = { isGift?: boolean; giftWrapping?: boolean }

export type GiftDetails = {
  isGift: boolean
  receiverName: string
  receiverPhone: string
  message: string
  giftWrapping: boolean
}

const GIFT_PHONE_RE = /^\+?[\d\s()-]{7,20}$/

function cleanGiftText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

/**
 * Validate + clean gift details from the client. A non-gift order carries no
 * gift data at all, whatever the payload claimed. Throws customer-safe
 * messages when a gift is missing its receiver.
 */
export function normalizeGiftDetails(input: unknown): GiftDetails {
  const raw = (input ?? {}) as Record<string, unknown>
  if (raw.isGift !== true) {
    return { isGift: false, receiverName: '', receiverPhone: '', message: '', giftWrapping: false }
  }
  const receiverName = cleanGiftText(raw.giftReceiverName ?? raw.receiverName, 120)
  const receiverPhone = cleanGiftText(raw.giftReceiverPhone ?? raw.receiverPhone, 25)
  const message = cleanGiftText(raw.giftMessage ?? raw.message, 500)
  if (receiverName.length < 2) throw new Error('Please enter the name of the person receiving this gift.')
  if (!GIFT_PHONE_RE.test(receiverPhone)) {
    throw new Error('Please enter a valid phone number for the person receiving this gift.')
  }
  return {
    isGift: true,
    receiverName,
    receiverPhone,
    message,
    giftWrapping: raw.giftWrapping === true,
  }
}

/** Gift wrapping fee from site_settings; 0 (free wrapping) when unset. */
export function parseGiftWrappingFee(settings?: Record<string, unknown> | null): number {
  if (!settings) return 0
  return feeValue(settings.gift_wrapping_fee, 0)
}

/** The fee charged: only for a gift the customer asked us to wrap. */
export function giftWrappingFeeFor(gift: GiftRequest | undefined, configuredFee: number): number {
  if (!gift?.isGift || !gift.giftWrapping) return 0
  return Number.isFinite(configuredFee) && configuredFee > 0 ? Math.round(configuredFee) : 0
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Sale price counts only when it is a real discount: 0 < salePrice < price. */
export function effectivePrice(book: {
  price: number | string
  salePrice?: number | string | null
  sale_price?: number | string | null
}): number {
  const price = Number(book.price)
  const saleRaw = book.salePrice ?? book.sale_price
  const sale = saleRaw == null ? NaN : Number(saleRaw)
  if (Number.isFinite(price) && Number.isFinite(sale) && sale > 0 && sale < price) {
    return round2(sale)
  }
  return round2(price)
}

export function shippingFeeFor(
  subtotal: number,
  deliveryMethod: DeliveryMethod,
  zone: DeliveryZone = 'port_harcourt',
  config: DeliveryConfig = DEFAULT_DELIVERY_CONFIG,
): number {
  if (deliveryMethod === 'pickup') return 0
  if (config.freeThreshold > 0 && subtotal >= config.freeThreshold) return 0
  return zone === 'nationwide' ? config.nationwideFee : config.portHarcourtFee
}

/**
 * Extract only { bookId, quantity } from whatever the client sent.
 * Accepts { bookId, quantity }, { id, quantity } and the legacy cart shape
 * { book: { id, ...anything }, quantity }. Client prices/totals/fees in the
 * payload are never read. Duplicate ids are merged.
 */
export function normalizeRequestedItems(input: unknown): RequestedItem[] {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error('Your cart is empty.')
  }
  if (input.length > MAX_DISTINCT_BOOKS * 2) {
    throw new Error('Too many items in this order.')
  }

  const merged = new Map<string, number>()
  for (const raw of input) {
    const item = (raw ?? {}) as Record<string, any>
    const bookIdRaw = item.bookId ?? item.id ?? item.book?.id
    const bookId = typeof bookIdRaw === 'string' ? bookIdRaw.trim() : ''
    if (!bookId) throw new Error('One of the items in your cart is invalid.')

    const quantity = Number(item.quantity)
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error('Item quantities must be whole numbers of at least 1.')
    }
    merged.set(bookId, (merged.get(bookId) ?? 0) + quantity)
  }

  if (merged.size > MAX_DISTINCT_BOOKS) {
    throw new Error('Too many different books in this order.')
  }

  const items: RequestedItem[] = []
  let totalQuantity = 0
  for (const [bookId, quantity] of merged) {
    if (quantity > MAX_QUANTITY_PER_BOOK) {
      throw new Error(`You can order at most ${MAX_QUANTITY_PER_BOOK} copies of one book per order.`)
    }
    totalQuantity += quantity
    items.push({ bookId, quantity })
  }
  if (totalQuantity > MAX_TOTAL_QUANTITY) {
    throw new Error('This order is too large. Please split it into smaller orders.')
  }
  return items
}

/**
 * Price an order entirely from server-side catalogue rows.
 * Throws with a customer-safe message when a book is missing, unpublished,
 * or out of stock (pre-order books may be ordered with zero stock).
 */
export function priceOrderFromCatalog(
  requested: RequestedItem[],
  catalog: PricedBook[],
  deliveryMethod: DeliveryMethod,
  zone: DeliveryZone = 'port_harcourt',
  config: DeliveryConfig = DEFAULT_DELIVERY_CONFIG,
  gift?: GiftRequest & { wrappingFee?: number },
): PricedOrder {
  const byId = new Map(catalog.map(b => [b.id, b]))
  const items: OrderLineSnapshot[] = []
  let subtotal = 0

  for (const { bookId, quantity } of requested) {
    const book = byId.get(bookId)
    if (!book) {
      throw new Error('One of the books in your cart is no longer available. Please refresh your cart.')
    }
    // status may be absent on databases that have not run the migration yet;
    // only an explicit non-published status blocks the sale.
    if (book.status != null && book.status !== 'published') {
      throw new Error(`"${book.title}" is not available for purchase yet.`)
    }
    const preOrder = Boolean(book.preOrder ?? book.pre_order)
    const stock = Number(book.stock ?? 0)
    if (!preOrder && stock < quantity) {
      throw new Error(
        stock > 0
          ? `Only ${stock} cop${stock === 1 ? 'y' : 'ies'} of "${book.title}" left in stock.`
          : `"${book.title}" is out of stock.`,
      )
    }
    const unitPrice = effectivePrice(book)
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`"${book.title}" cannot be ordered right now. Please contact us.`)
    }
    const lineTotal = round2(unitPrice * quantity)
    subtotal = round2(subtotal + lineTotal)
    items.push({
      book: {
        id: book.id,
        title: book.title,
        author: book.author ?? '',
        price: unitPrice,
        stock,
        preOrder,
        ...(book.coverUrl ?? book.cover_url ? { coverUrl: (book.coverUrl ?? book.cover_url) as string } : {}),
        ...(book.category ? { category: book.category } : {}),
        ...(book.isbn ? { isbn: book.isbn } : {}),
      },
      quantity,
      unitPrice,
      lineTotal,
    })
  }

  const shippingFee = shippingFeeFor(subtotal, deliveryMethod, zone, config)
  const giftWrappingFee = giftWrappingFeeFor(gift, gift?.wrappingFee ?? 0)
  return {
    items,
    subtotal,
    shippingFee,
    giftWrappingFee,
    total: round2(subtotal + shippingFee + giftWrappingFee),
    freeDelivery: deliveryMethod === 'delivery' && shippingFee === 0,
  }
}

export function computeTotals(
  lines: { price: number | string; salePrice?: number | string | null; quantity: number }[],
  deliveryMethod: DeliveryMethod,
  zone: DeliveryZone = 'port_harcourt',
  config: DeliveryConfig = DEFAULT_DELIVERY_CONFIG,
  gift?: GiftRequest & { wrappingFee?: number },
): { subtotal: number; shippingFee: number; giftWrappingFee: number; total: number; freeDelivery: boolean } {
  const subtotal = round2(
    lines.reduce((sum, l) => sum + effectivePrice(l) * l.quantity, 0),
  )
  const shippingFee = shippingFeeFor(subtotal, deliveryMethod, zone, config)
  const giftWrappingFee = giftWrappingFeeFor(gift, gift?.wrappingFee ?? 0)
  return {
    subtotal,
    shippingFee,
    giftWrappingFee,
    total: round2(subtotal + shippingFee + giftWrappingFee),
    freeDelivery: deliveryMethod === 'delivery' && shippingFee === 0,
  }
}
