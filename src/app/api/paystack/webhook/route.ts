import { NextResponse } from 'next/server'
import crypto from 'crypto'
import { confirmPaidOrder } from '@/lib/order-confirm'

// Paystack webhook. On charge.success it confirms the EXISTING pending
// order (created before checkout) through the same atomic path as
// /api/orders/verify, so a payment whose browser callback never fired
// still marks the order paid exactly once. It never creates orders from
// client-supplied metadata.

export async function POST(req: Request) {
  try {
    const secret = process.env.PAYSTACK_SECRET_KEY
    if (!secret) {
      return NextResponse.json({ error: 'Configuration error' }, { status: 500 })
    }

    const buffer = Buffer.from(await req.arrayBuffer())
    const signature = req.headers.get('x-paystack-signature')
    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 401 })
    }
    const expected = crypto.createHmac('sha512', secret).update(buffer).digest('hex')
    const expectedBuf = Buffer.from(expected, 'utf8')
    const signatureBuf = Buffer.from(signature, 'utf8')
    if (
      expectedBuf.length !== signatureBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, signatureBuf)
    ) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }

    let event: any
    try {
      event = JSON.parse(buffer.toString('utf-8'))
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    }

    if (event?.event !== 'charge.success') {
      return NextResponse.json({ status: 'ignored' })
    }

    const reference = event?.data?.reference
    if (!reference || typeof reference !== 'string') {
      return NextResponse.json({ error: 'Missing payment reference' }, { status: 400 })
    }

    const amountPaid = Number(event.data.amount) / 100 // kobo → naira
    const result = await confirmPaidOrder({
      reference,
      amountPaid,
      currency: event.data.currency ?? null,
    })

    switch (result.outcome) {
      case 'confirmed':
      case 'already_paid':
        return NextResponse.json({ status: 'ok' })
      case 'not_found':
        // Orphan payment. Error (not success) so it is visible and retried;
        // pending orders are created before payment, so this means the
        // order row is genuinely missing and needs manual follow-up.
        console.error(`[paystack-webhook] Orphan payment, no order for reference ${reference}`)
        return NextResponse.json({ error: 'No matching order for payment' }, { status: 404 })
      case 'amount_mismatch':
      case 'currency_mismatch':
        console.error(`[paystack-webhook] ${result.outcome} for reference ${reference}`)
        return NextResponse.json({ error: 'Payment does not match order' }, { status: 400 })
      default:
        return NextResponse.json({ error: 'Order could not be confirmed' }, { status: 409 })
    }
  } catch (error: any) {
    console.error('Webhook error:', error)
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
