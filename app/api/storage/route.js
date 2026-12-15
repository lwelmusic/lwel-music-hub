import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectsCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { SUPABASE_URL, SUPABASE_KEY } from '../../../lib/supabase'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Which R2 bucket holds which kind of file. "audio" is private (only short-lived links work);
// "covers" and "avatars" are public buckets shown through their own public addresses.
const BUCKET_OF = {
  audio: process.env.R2_AUDIO_BUCKET,
  covers: process.env.R2_COVERS_BUCKET,
  avatars: process.env.R2_AVATARS_BUCKET
}
const MAX_BYTES = { audio: 20 * 1024 * 1024, covers: 10 * 1024 * 1024, avatars: 10 * 1024 * 1024 }
const TYPES = { audio: ['audio/mpeg'], covers: ['image/jpeg', 'image/png'], avatars: ['image/jpeg', 'image/png'] }

let s3
function client() {
  if (!s3) {
    s3 = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY },
      // R2 does not understand the newer automatic checksum headers, so only add them when required.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED'
    })
  }
  return s3
}

const fail = (error, status = 400) => NextResponse.json({ error }, { status })
const safeKey = (k) => typeof k === 'string' && k.length > 0 && k.length < 300 && !k.includes('..') && !k.startsWith('/')

export async function POST(req) {
  let body
  try { body = await req.json() } catch (e) { return fail('Bad request') }
  const { action, bucket } = body
  const r2Bucket = BUCKET_OF[bucket]
  if (!r2Bucket) return fail('Unknown bucket')
  if (!process.env.R2_ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) return fail('Storage is not configured', 500)

  // Ask Supabase who is calling. Everything below runs with that person's own permissions.
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    global: { headers: token ? { Authorization: 'Bearer ' + token } : {} },
    auth: { persistSession: false, autoRefreshToken: false }
  })
  let user = null, isAdmin = false
  if (token) {
    const { data } = await sb.auth.getUser(token)
    user = data?.user || null
    if (user) {
      const { data: p } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle()
      isAdmin = p?.role === 'admin'
    }
  }
  const mayWrite = (key) => !!user && safeKey(key) && (isAdmin || key.startsWith(user.id + '/'))

  try {
    if (action === 'put') {
      const { key, contentType, size } = body
      if (!mayWrite(key)) return fail('Not allowed', 403)
      if (!TYPES[bucket].includes(contentType)) return fail('That file type is not accepted')
      if (!Number.isFinite(size) || size <= 0 || size > MAX_BYTES[bucket]) return fail('That file is too large')
      const url = await getSignedUrl(client(), new PutObjectCommand({ Bucket: r2Bucket, Key: key, ContentType: contentType, ContentLength: size }), { expiresIn: 900 })
      return NextResponse.json({ url })
    }

    if (action === 'get') {
      const { key, seconds, download } = body
      if (bucket !== 'audio' || !safeKey(key)) return fail('Not allowed', 403)
      // The song list already hides unpublished songs from other people, so if this person can see the song, they may play it.
      const { data: song } = await sb.from('songs').select('id').eq('audio_key', key).limit(1).maybeSingle()
      if (!song) return fail('Not allowed', 403)
      const params = { Bucket: r2Bucket, Key: key }
      if (download) params.ResponseContentDisposition = `attachment; filename*=UTF-8''${encodeURIComponent(String(download)).slice(0, 200)}`
      const url = await getSignedUrl(client(), new GetObjectCommand(params), { expiresIn: Math.min(Math.max(Number(seconds) || 3600, 60), 3600) })
      return NextResponse.json({ url })
    }

    if (action === 'delete') {
      const keys = Array.isArray(body.keys) ? body.keys : []
      if (keys.length === 0 || keys.length > 1000 || !keys.every(mayWrite)) return fail('Not allowed', 403)
      await client().send(new DeleteObjectsCommand({ Bucket: r2Bucket, Delete: { Objects: keys.map((k) => ({ Key: k })), Quiet: true } }))
      return NextResponse.json({ ok: true })
    }

    if (action === 'list') {
      const prefix = body.prefix
      if (!isAdmin || !safeKey(prefix)) return fail('Not allowed', 403)
      const out = await client().send(new ListObjectsV2Command({ Bucket: r2Bucket, Prefix: prefix.replace(/\/?$/, '/'), MaxKeys: 1000 }))
      const cut = prefix.replace(/\/?$/, '/').length
      return NextResponse.json({ files: (out.Contents || []).map((o) => ({ name: o.Key.slice(cut) })) })
    }
  } catch (e) {
    console.error('storage route', action, e)
    return fail('Storage error', 500)
  }
  return fail('Unknown action')
}
