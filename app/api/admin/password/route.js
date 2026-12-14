import { createClient } from '@supabase/supabase-js'
import { randomInt } from 'crypto'

export const dynamic = 'force-dynamic'

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gfsxqbuyjluagbrnurlm.supabase.co'
const ANON = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_HL18M6IGUFZ62M5EtadC5w_99KHUUpN'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
const json = (body, status = 200) => Response.json(body, { status })

// Sets a temporary password for an artist who is locked out. Only a signed-in administrator can use it.
// Needs the private key SUPABASE_SERVICE_ROLE_KEY in Vercel; until it is added this answers with a clear message.
export async function POST(req) {
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!service) return json({ error: 'This feature is not switched on yet. The private key has not been added to Vercel.' }, 501)

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Please sign in again.' }, 401)
  const asUser = createClient(URL_, ANON, { global: { headers: { Authorization: 'Bearer ' + token } }, auth: { persistSession: false, autoRefreshToken: false } })
  const { data: u } = await asUser.auth.getUser(token)
  if (!u || !u.user) return json({ error: 'Please sign in again.' }, 401)
  const { data: me } = await asUser.from('profiles').select('role').eq('id', u.user.id).single()
  if (!me || me.role !== 'admin') return json({ error: 'Only administrators can do this.' }, 403)

  let body = {}
  try { body = await req.json() } catch (e) {}
  const userId = String(body.userId || '')
  if (!/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: 'Choose an account first.' }, 400)
  const { data: target } = await asUser.from('profiles').select('role').eq('id', userId).single()
  if (!target) return json({ error: 'Account not found.' }, 404)
  if (target.role === 'admin') return json({ error: 'Administrator passwords cannot be set here.' }, 400)

  let password = ''
  for (let i = 0; i < 12; i++) password += ALPHABET[randomInt(ALPHABET.length)]
  const admin = createClient(URL_, service, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await admin.auth.admin.updateUserById(userId, { password })
  if (error) return json({ error: 'Could not set the password: ' + error.message }, 500)
  return json({ password })
}
