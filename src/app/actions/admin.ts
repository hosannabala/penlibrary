'use server'

import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@/lib/supabase'
import { requireAdmin } from '@/lib/server-auth'

/**
 * Is this caller an admin?
 *
 * Security: this must not be an enumeration oracle. The email argument on
 * its own proves nothing, so without proof of identity we return false:
 *  - with a Supabase access token, the token is verified and its email must
 *    match the queried email before the admins table is consulted;
 *  - with a valid signed admin-session cookie for that email, true.
 * Callers (admin page) should pass the session access token:
 *   checkAdminStatus(user.email, session.access_token)
 * then call loginAdminAction(session.access_token) as before.
 */
export async function checkAdminStatus(
  email: string | null | undefined,
  accessToken?: string | null,
): Promise<boolean> {
  if (!email) return false
  const normalized = email.trim().toLowerCase()

  try {
    if (accessToken) {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (!url || !anon) return false
      const client = createClient(url, anon, { auth: { persistSession: false } })
      const { data: { user }, error } = await client.auth.getUser(accessToken)
      if (error || !user?.email) return false
      if (user.email.trim().toLowerCase() !== normalized) return false

      const supabase = createServerClient()
      const { data } = await supabase
        .from('admins')
        .select('uid')
        .ilike('email', normalized)
        .limit(1)
      return (data?.length ?? 0) > 0
    }

    // No token: only an existing signed admin session for this email counts.
    const sessionEmail = await requireAdmin().catch(() => null)
    return sessionEmail != null && sessionEmail.trim().toLowerCase() === normalized
  } catch {
    return false
  }
}

export async function addAdmin(email: string, _addedBy: string) {
  await requireAdmin()
  const supabase = createServerClient()
  const { data: existing } = await supabase.from('admins').select('uid').eq('email', email).limit(1)
  if (existing?.length) return { success: false, message: 'User is already an admin' }
  const { error } = await supabase.from('admins').insert({ uid: email, email })
  if (error) return { success: false, message: error.message }
  return { success: true, message: 'Admin added successfully' }
}

export async function removeAdmin(email: string) {
  await requireAdmin()
  const supabase = createServerClient()
  const { error } = await supabase.from('admins').delete().eq('email', email)
  if (error) return { success: false, message: error.message }
  return { success: true, message: 'Admin removed successfully' }
}

export async function getAdmins() {
  await requireAdmin()
  const supabase = createServerClient()
  const { data } = await supabase.from('admins').select('*')
  return { firestoreAdmins: data ?? [], legacyAdmins: [] }
}
