import { NextResponse } from 'next/server'

// Nomba is not used. Disabled so this route cannot create orders.
export async function POST() {
  return NextResponse.json({ error: 'Not available' }, { status: 410 })
}
