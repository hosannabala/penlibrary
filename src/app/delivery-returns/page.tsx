import type { Metadata } from 'next'
import Link from 'next/link'
import { getSettings } from '../../lib/settings'
import { parseDeliveryConfig, DELIVERY_ZONE_LABELS } from '../../lib/pricing'

export const metadata: Metadata = {
  title: 'Delivery & Returns',
  description:
    'Pen Library delivery fees for Port Harcourt and nationwide orders, free pickup, and what to do if a book arrives damaged or wrong.',
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2
        className="text-base font-bold uppercase tracking-widest text-navy mb-4"
        style={{ borderLeft: '3px solid #F07A22', paddingLeft: '12px' }}
      >
        {title}
      </h2>
      <div className="text-sm text-charcoal/70 leading-relaxed space-y-3 pl-[15px]">
        {children}
      </div>
    </section>
  )
}

function feeLabel(fee: number) {
  return fee === 0 ? 'Free' : `₦${fee.toLocaleString()}`
}

export default async function DeliveryReturnsPage() {
  const settings = await getSettings()
  // Same manual fees checkout charges, set by admin in Settings,
  // with the shared defaults when a value has not been set.
  const config = parseDeliveryConfig(settings)
  const phoneDigits = (settings.phone || '').replace(/\D/g, '')
  const hasRealPhone = phoneDigits.length >= 10 && phoneDigits !== '2348000000000'
  const hasRealEmail = Boolean(settings.email) && settings.email !== 'penlibrary@email.com'
  const whatsappUrl = hasRealPhone
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent('Hello Pen Library, I have a question about delivery or a return.')}`
    : ''

  const zones = [
    { label: DELIVERY_ZONE_LABELS.port_harcourt, fee: config.portHarcourtFee },
    { label: DELIVERY_ZONE_LABELS.nationwide, fee: config.nationwideFee },
  ]

  return (
    <div className="max-w-3xl mx-auto py-12 px-4">
      <div className="mb-10">
        <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{ color: '#F07A22' }}>
          Help
        </p>
        <h1 className="text-3xl font-bold text-navy mb-2">Delivery &amp; Returns</h1>
        <p className="text-sm text-charcoal/60 leading-relaxed">
          How your books reach you, what delivery costs, and what to do if something
          arrives damaged or wrong.
        </p>
      </div>

      <Section title="Delivery fees">
        <div className="border border-beige rounded-none">
          {zones.map((zone, i) => (
            <div
              key={zone.label}
              className={`flex items-center justify-between gap-4 px-4 py-3.5 ${
                i > 0 ? 'border-t border-beige' : ''
              }`}
            >
              <span className="min-w-0 font-medium text-charcoal">{zone.label}</span>
              <span className="shrink-0 font-bold text-terracotta">{feeLabel(zone.fee)}</span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-4 border-t border-beige px-4 py-3.5">
            <span className="min-w-0 font-medium text-charcoal">Pickup from our store</span>
            <span className="shrink-0 font-bold text-terracotta">Free</span>
          </div>
        </div>
        {config.freeThreshold > 0 && (
          <p>
            Delivery is <strong className="text-charcoal">free on orders of ₦{config.freeThreshold.toLocaleString()} or more</strong>{' '}
            (books subtotal), whichever zone you choose at checkout.
          </p>
        )}
        <p>
          The fee for your zone is shown at checkout before you pay, so the total you
          see is the total you are charged.
        </p>
      </Section>

      <Section title="Pickup">
        <p>
          Pickup is free. Choose <strong className="text-charcoal">Free Pickup</strong> at checkout and collect
          from <span className="font-medium text-charcoal">{settings.pickup_address}</span>.
        </p>
        <p>
          We will message you on WhatsApp when your order is ready. Please bring your
          order confirmation or reference when you come.
        </p>
      </Section>

      <Section title="Delivery timing">
        <p>
          After payment, we confirm your order and message you on WhatsApp to agree
          dispatch and delivery timing for your location. Timing depends on where you
          are and courier availability, so we confirm it with you directly rather than
          promise a fixed number of days here.
        </p>
        <p>
          Please make sure the phone number you give at checkout is reachable on
          WhatsApp, and that your delivery address is complete. This helps your books
          reach you without delays.
        </p>
      </Section>

      <Section title="If a book arrives damaged or wrong">
        <p>
          If a book arrives damaged, or you receive a different book from the one you
          ordered, please contact us promptly after receiving it and we will sort it
          out with you.
        </p>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>Message us on WhatsApp or email us with your order reference.</li>
          <li>A photo of the damage, or of the book you received, helps us resolve it faster.</li>
          <li>Please keep the book and its packaging until we agree the next step with you.</li>
        </ul>
        <p>
          Depending on the situation and stock, we will agree a replacement, exchange
          or another fair resolution with you directly.
        </p>
      </Section>

      <Section title="Changed your mind?">
        <p>
          If you change your mind about a book, contact us and we will talk it through.
          What we can offer depends on the condition of the book and whether it can be
          resold, so please keep it unused and in its original condition, and reach
          out as soon as you can.
        </p>
      </Section>

      <div className="border border-beige bg-offwhite p-5 rounded-none">
        <h2 className="text-sm font-bold uppercase tracking-widest text-navy mb-2">
          Talk to us
        </h2>
        <p className="text-sm text-charcoal/70 leading-relaxed mb-4">
          Questions about delivery, pickup or a return? The fastest way to reach us is
          WhatsApp. Please include your order reference if you have one.
        </p>
        <div className="flex flex-col gap-3 min-[420px]:flex-row min-[420px]:flex-wrap">
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center bg-terracotta px-5 py-3 text-sm font-bold uppercase tracking-wide text-white transition-colors hover:bg-terracotta/90 rounded-none text-center"
            >
              Chat on WhatsApp
            </a>
          )}
          {hasRealEmail && (
            <a
              href={`mailto:${settings.email}`}
              className="inline-flex min-h-[44px] items-center justify-center border border-navy px-5 py-3 text-sm font-bold uppercase tracking-wide text-navy transition-colors hover:bg-navy hover:text-white rounded-none text-center break-all"
            >
              Email Us
            </a>
          )}
          <Link
            href="/catalog"
            className="inline-flex min-h-[44px] items-center justify-center border border-beige bg-white px-5 py-3 text-sm font-bold uppercase tracking-wide text-charcoal transition-colors hover:border-terracotta hover:text-terracotta rounded-none text-center"
          >
            Continue Shopping
          </Link>
        </div>
        {!whatsappUrl && !hasRealEmail && (
          <p className="mt-3 text-sm text-charcoal/60">
            You can also reach us through the{' '}
            <Link href="/contact" className="font-semibold text-terracotta hover:underline">
              contact page
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  )
}
