import { createServerClient } from './supabase'
import { sendOrderConfirmationEmail } from './email'
import { sendTelegramOrderAlert } from './telegram'

// Shared, atomic, idempotent payment-confirmation path used by BOTH
// POST /api/orders/verify (browser callback) and the Paystack webhook.
// Whichever arrives first claims the order with a conditional update
// (payment_status pending/null -> paid); only the claim winner decrements
// stock, awards XP and sends the confirmation email. The loser sees
// 'already_paid' and does none of those things again.

export type ConfirmOutcome =
  | 'confirmed'
  | 'already_paid'
  | 'not_found'
  | 'amount_mismatch'
  | 'currency_mismatch'
  | 'not_claimable'

export type ConfirmResult = {
  outcome: ConfirmOutcome
  reference: string
  orderTotal?: number
  amountPaid: number
  stockFailures: { bookId: string; quantity: number; reason: string }[]
}

type OrderItemLike = {
  book?: { id?: string; title?: string; price?: number; salePrice?: number; preOrder?: boolean }
  bookId?: string
  id?: string
  quantity?: number
  unitPrice?: number
}

function itemBookId(item: OrderItemLike): string | null {
  return item.book?.id ?? item.bookId ?? item.id ?? null
}

async function awardXp(db: ReturnType<typeof createServerClient>, userId: string) {
  const { data: profile } = await db
    .from('user_profiles')
    .select('xp, streak')
    .eq('uid', userId)
    .maybeSingle()
  if (!profile) return
  const newXp = (profile.xp ?? 0) + 100
  let level = 'Bronze'
  if (newXp >= 5000) level = 'Platinum'
  else if (newXp >= 1500) level = 'Gold'
  else if (newXp >= 500) level = 'Silver'
  const { error } = await db
    .from('user_profiles')
    .update({ xp: newXp, level, streak: (profile.streak ?? 0) + 1 })
    .eq('uid', userId)
  if (error) console.error('[order-confirm] XP award failed:', error.message)
}

export async function confirmPaidOrder(input: {
  reference: string
  /** Amount actually paid, in naira (already converted from kobo). */
  amountPaid: number
  /** Currency reported by Paystack, if present. */
  currency?: string | null
}): Promise<ConfirmResult> {
  const { reference, amountPaid } = input
  const base: ConfirmResult = { outcome: 'not_found', reference, amountPaid, stockFailures: [] }
  const db = createServerClient()

  const { data: order, error: fetchError } = await db
    .from('orders')
    .select('*')
    .eq('payment_reference', reference)
    .maybeSingle()
  if (fetchError) throw fetchError
  if (!order) {
    // Orphan payment: money may have been taken but there is no order to
    // confirm. This is an error, never a success.
    console.error(`[order-confirm] Orphan payment: no order for reference ${reference} (paid ₦${amountPaid})`)
    return base
  }

  const orderTotal = Number(order.total)
  base.orderTotal = orderTotal

  if (order.payment_status === 'paid') {
    return { ...base, outcome: 'already_paid' }
  }

  if (!input.currency || input.currency.toUpperCase() !== 'NGN') {
    console.error(`[order-confirm] Currency mismatch for ${reference}: paid in ${input.currency}, expected NGN`)
    return { ...base, outcome: 'currency_mismatch' }
  }

  // Amount must cover the server-computed order total (sub-kobo tolerance
  // only; Paystack amounts are exact kobo). Overpayment is recorded.
  if (!Number.isFinite(amountPaid) || amountPaid < orderTotal - 0.01) {
    console.error(`[order-confirm] Amount mismatch for ${reference}: paid ₦${amountPaid}, expected ₦${orderTotal}`)
    return { ...base, outcome: 'amount_mismatch' }
  }

  // Atomic claim: only one caller can flip pending/null -> paid.
  const { data: claimed, error: claimError } = await db
    .from('orders')
    .update({ status: 'processing', payment_status: 'paid', amount_paid: amountPaid })
    .eq('payment_reference', reference)
    .or('payment_status.eq.pending,payment_status.is.null')
    .select('*')
    .maybeSingle()
  if (claimError) throw claimError

  if (!claimed) {
    // Lost the race, or the order is in some other state (e.g. cancelled).
    const { data: fresh } = await db
      .from('orders')
      .select('payment_status')
      .eq('payment_reference', reference)
      .maybeSingle()
    if (fresh?.payment_status === 'paid') return { ...base, outcome: 'already_paid' }
    console.error(`[order-confirm] Order ${reference} not claimable (payment_status=${fresh?.payment_status ?? 'unknown'})`)
    return { ...base, outcome: 'not_claimable' }
  }

  // ── Claim winner only below this line ─────────────────────────────────────

  const items: OrderItemLike[] = Array.isArray(claimed.items) ? claimed.items : []
  const stockFailures: ConfirmResult['stockFailures'] = []
  for (const item of items) {
    const bookId = itemBookId(item)
    const quantity = Number(item.quantity ?? 0)
    if (!bookId || quantity <= 0) continue
    const { data: decremented, error: rpcError } = await db.rpc('decrement_stock', {
      book_id: bookId,
      qty: quantity,
    })
    if (rpcError || decremented !== true) {
      const reason = rpcError ? rpcError.message : 'insufficient stock at confirmation time'
      if (item.book?.preOrder) {
        // Expected for pre-orders with no stock yet; not a failure.
        console.log(`[order-confirm] Pre-order ${bookId} x${quantity} for ${reference}: stock not decremented (${reason})`)
      } else {
        console.error(`[order-confirm] STOCK DECREMENT FAILED for ${reference}: book ${bookId} x${quantity} — ${reason}`)
        stockFailures.push({ bookId, quantity, reason })
      }
    }
  }

  if (stockFailures.length > 0) {
    // Flag on the order row for admin follow-up. The columns come from
    // supabase/migration-2026-12-23-penlibrary-fixes.sql; if that migration
    // has not run yet this update fails and we keep the console.error above.
    const { error: flagError } = await db
      .from('orders')
      .update({
        stock_decrement_failed: true,
        stock_decrement_note: stockFailures
          .map(f => `${f.bookId} x${f.quantity}: ${f.reason}`)
          .join('; ')
          .slice(0, 1000),
      })
      .eq('payment_reference', reference)
    if (flagError) {
      console.error('[order-confirm] Could not flag stock failure on order (migration pending?):', flagError.message)
    }
  }

  if (claimed.user_id) {
    try {
      await awardXp(db, claimed.user_id)
    } catch (err) {
      console.error('[order-confirm] XP award error:', err)
    }
  }

  // Admin Telegram alert: claim-winner only, so exactly once per paid order.
  // No-op unless TELEGRAM_BOT_TOKEN + TELEGRAM_ADMIN_CHAT_ID are set, and it
  // never throws into the payment flow.
  sendTelegramOrderAlert({
    orderRef: reference,
    items: items.map(i => ({
      title: i.book?.title ?? 'Book',
      quantity: Number(i.quantity ?? 1),
      price: Number(i.unitPrice ?? i.book?.price ?? 0),
    })),
    total: orderTotal,
    customerName: claimed.customer_name ?? null,
    customerPhone: claimed.customer_phone ?? null,
    customerEmail: claimed.customer_email ?? null,
    deliveryMethod: claimed.delivery_method === 'pickup' ? 'pickup' : 'delivery',
    address: claimed.address ?? null,
    gift: claimed.is_gift
      ? {
          receiverName: claimed.gift_receiver_name ?? null,
          receiverPhone: claimed.gift_receiver_phone ?? null,
          message: claimed.gift_message ?? null,
          wrapping: Boolean(claimed.gift_wrapping),
          wrappingFee: Number(claimed.gift_wrapping_fee ?? 0),
        }
      : null,
    // Pre-migration gift orders keep their details in courier_name.
    giftNote:
      !claimed.is_gift && typeof claimed.courier_name === 'string' && claimed.courier_name.includes('GIFT for ')
        ? claimed.courier_name.slice(claimed.courier_name.indexOf('GIFT for '))
        : null,
  }).catch(err => console.error('[telegram] order alert failed:', err))

  if (claimed.customer_email) {
    const emailItems = items.map(i => ({
      title: i.book?.title ?? 'Book',
      quantity: Number(i.quantity ?? 1),
      price: Number(i.unitPrice ?? i.book?.price ?? 0),
    }))
    sendOrderConfirmationEmail({
      to: claimed.customer_email,
      customerName: claimed.customer_name ?? 'Customer',
      orderRef: reference,
      items: emailItems,
      total: orderTotal,
      deliveryMethod: claimed.delivery_method === 'pickup' ? 'pickup' : 'delivery',
      shippingAddress: claimed.address ?? undefined,
      gift: claimed.is_gift
        ? { receiverName: claimed.gift_receiver_name ?? null, wrapping: Boolean(claimed.gift_wrapping) }
        : null,
    }).catch(err => console.error('[email] order confirmation failed:', err))
  }

  return { ...base, outcome: 'confirmed', stockFailures }
}
