import { NextResponse } from 'next/server'
import { confirmPaidOrder } from '@/lib/order-confirm'

export async function POST(req: Request) {
  try {
    const { reference } = await req.json()

    if (!reference || typeof reference !== 'string' || reference.length > 100) {
      return NextResponse.json({ error: 'Order reference is required' }, { status: 400 })
    }
    if (!process.env.PAYSTACK_SECRET_KEY) {
      return NextResponse.json({ error: 'Paystack not configured' }, { status: 500 })
    }

    // Verify with Paystack
    const verifyRes = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } },
    )
    const verifyData = await verifyRes.json()

    if (!verifyData.status || verifyData.data?.status !== 'success') {
      return NextResponse.json({ error: 'Payment not confirmed by Paystack' }, { status: 400 })
    }
    if (verifyData.data.reference && verifyData.data.reference !== reference) {
      return NextResponse.json({ error: 'Payment reference mismatch' }, { status: 400 })
    }

    const amountPaid = Number(verifyData.data.amount) / 100 // kobo → naira
    const result = await confirmPaidOrder({
      reference,
      amountPaid,
      currency: verifyData.data.currency ?? null,
    })

    switch (result.outcome) {
      case 'confirmed':
      case 'already_paid':
        return NextResponse.json({ success: true, message: 'Order confirmed' })
      case 'not_found':
        // Orphan payment: paid, but no order exists. Never report success.
        return NextResponse.json(
          { error: 'Payment received but no matching order was found. Please contact us with your reference.' },
          { status: 404 },
        )
      case 'amount_mismatch':
        return NextResponse.json({ error: 'Payment amount does not match order total' }, { status: 400 })
      case 'currency_mismatch':
        return NextResponse.json({ error: 'Payment currency does not match order currency' }, { status: 400 })
      default:
        return NextResponse.json(
          { error: 'Order could not be confirmed. Please contact us with your reference.' },
          { status: 409 },
        )
    }
  } catch (error: any) {
    console.error('Verify error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
