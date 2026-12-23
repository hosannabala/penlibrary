import { NextResponse } from 'next/server'
import { getSettings } from '@/lib/settings'
import { parseDeliveryConfig, DELIVERY_ZONE_LABELS } from '@/lib/pricing'

// Manual delivery rates (admin-set in Settings). Shipbubble is no longer
// used; checkout reads settings directly and the server recomputes fees.
export async function POST() {
  const config = parseDeliveryConfig(await getSettings())
  return NextResponse.json({
    couriers: [
      { serviceCode: 'port_harcourt', name: DELIVERY_ZONE_LABELS.port_harcourt, fee: config.portHarcourtFee, deliveryEta: '' },
      { serviceCode: 'nationwide', name: DELIVERY_ZONE_LABELS.nationwide, fee: config.nationwideFee, deliveryEta: '' },
    ],
    freeDeliveryThreshold: config.freeThreshold,
  })
}
