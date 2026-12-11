import { supabase } from '../lib/supabase'

export const dynamic = 'force-dynamic'

const BASE = 'https://lwelmusic.com'

export default async function sitemap() {
  const fixed = ['', '/p/about', '/p/terms', '/p/privacy', '/p/copyright', '/p/contributor-agreement', '/p/contact', '/discover', '/artists', '/playlists', '/register', '/check']
    .map((path) => ({ url: BASE + path, changeFrequency: path === '' ? 'daily' : 'monthly', priority: path === '' ? 1 : 0.5 }))
  try {
    const [songs, artists, lists] = await Promise.all([
      supabase.from('songs').select('id,updated_at').eq('status', 'approved').order('created_at', { ascending: false }).limit(1000),
      supabase.from('profiles').select('id,updated_at').neq('role', 'admin').eq('suspended', false).limit(1000),
      supabase.from('playlists').select('id,updated_at').eq('published', true).limit(200)
    ])
    const entry = (prefix, priority) => (r) => ({ url: `${BASE}/${prefix}/${r.id}`, lastModified: r.updated_at ? new Date(r.updated_at) : undefined, priority })
    return [
      ...fixed,
      ...(songs.data || []).map(entry('song', 0.8)),
      ...(artists.data || []).map(entry('artist', 0.7)),
      ...(lists.data || []).map(entry('playlist', 0.6))
    ]
  } catch (e) {
    return fixed
  }
}
