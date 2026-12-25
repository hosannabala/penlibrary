// Telegram order alerts for the admin.
//
// Server-only. Reads TELEGRAM_BOT_TOKEN + TELEGRAM_ADMIN_CHAT_ID from the
// environment; if either is unset this is a silent no-op so payments work
// exactly as before. Never throws: a Telegram outage must never break or
// delay order confirmation beyond the short fetch timeout below.

export type TelegramOrderAlert = {
  orderRef: string
  items: { title: string; quantity: number; price: number }[]
  total: number
  customerName?: string | null
  customerPhone?: string | null
  customerEmail?: string | null
  deliveryMethod: 'delivery' | 'pickup'
  address?: string | null
  gift?: {
    receiverName?: string | null
    receiverPhone?: string | null
    message?: string | null
    wrapping?: boolean
    wrappingFee?: number
  } | null
  /** Pre-migration fallback note kept in courier_name (see actions/orders). */
  giftNote?: string | null
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export async function sendTelegramOrderAlert(order: TelegramOrderAlert): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chatId = process.env.TELEGRAM_ADMIN_CHAT_ID
  if (!token || !chatId) return

  try {
    const lines = [
      '📚 <b>New paid order — Pen Library</b>',
      `Order: <b>${escapeHtml(order.orderRef)}</b>`,
      '',
      ...order.items.map(
        i => `• ${escapeHtml(i.title)} ×${i.quantity} — ₦${(i.price * i.quantity).toLocaleString()}`
      ),
      '',
      `Total paid: <b>₦${order.total.toLocaleString()}</b>`,
      `Customer: ${escapeHtml(order.customerName ?? '—')}`,
      `Phone: ${escapeHtml(order.customerPhone ?? '—')}`,
      `Email: ${escapeHtml(order.customerEmail ?? '—')}`,
      order.deliveryMethod === 'pickup'
        ? 'Fulfilment: <b>Pickup</b>'
        : `Delivery to: ${escapeHtml(order.address ?? '—')}`,
      ...(order.gift
        ? [
            '',
            '🎁 <b>This is a gift — hide the price</b>',
            `Receiver: ${escapeHtml(order.gift.receiverName ?? '—')} (${escapeHtml(order.gift.receiverPhone ?? '—')})`,
            order.gift.wrapping
              ? `Wrapping: <b>Yes</b>${order.gift.wrappingFee ? ` (₦${order.gift.wrappingFee.toLocaleString()} paid)` : ' (free)'}`
              : 'Wrapping: No',
            ...(order.gift.message ? [`Gift message: “${escapeHtml(order.gift.message)}”`] : []),
          ]
        : order.giftNote
          ? ['', `🎁 <b>${escapeHtml(order.giftNote)}</b>`]
          : []),
      '',
      'Admin: https://penlibrary.vercel.app/admin',
    ]

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 5000)
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n'),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: controller.signal,
      })
      if (!res.ok) {
        console.error(`[telegram] order alert failed: HTTP ${res.status}`)
      }
    } finally {
      clearTimeout(timeout)
    }
  } catch (err) {
    console.error('[telegram] order alert error:', err)
  }
}
