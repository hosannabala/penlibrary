'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase'
import { requireAdmin } from '@/lib/server-auth'
import type { SiteSettings } from '@/lib/settings'

export async function getSettingsAction(): Promise<SiteSettings> {
  await requireAdmin()
  // Strict read for the admin form: never hand back placeholder defaults on
  // a database error, or saving the form would overwrite live store details.
  const { DEFAULT_SETTINGS } = await import('@/lib/settings')
  const db = createServerClient()
  const { data, error } = await db.from('site_settings').select('key, value')
  if (error) throw new Error('Could not load store settings. Nothing was changed.')
  const map: Record<string, string> = {}
  for (const row of data ?? []) map[row.key] = row.value
  return { ...DEFAULT_SETTINGS, ...map }
}

export async function updateAllSettingsAction(settings: Partial<SiteSettings>) {
  await requireAdmin()
  const db = createServerClient()
  const NUMERIC_KEYS = new Set(['delivery_fee_port_harcourt', 'delivery_fee_nationwide', 'free_delivery_threshold', 'low_stock_threshold', 'gift_wrapping_fee'])
  const rows = Object.entries(settings).map(([key, value]) => ({
    key,
    value: NUMERIC_KEYS.has(key)
      ? String(value ?? '').replace(/[^0-9]/g, '') || '0'
      : key === 'show_stock_count_to_customers'
        ? value === 'false' ? 'false' : 'true'
        : value ?? '',
  }))
  const { error } = await db
    .from('site_settings')
    .upsert(rows, { onConflict: 'key' })
  if (error) throw error
  revalidatePath('/', 'layout')
}
