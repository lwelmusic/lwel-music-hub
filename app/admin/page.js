'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import PasswordInput from '../../components/PasswordInput'
import Avatar from '../../components/Avatar'
import { toSquareJpeg, checkAudio, uploadFile, friendlyError } from '../../lib/media'
import { generateCover } from '../../lib/coverArt'
import { normalizePhone } from '../../lib/phone'
import StatsChart from '../../components/StatsChart'
import { DEFAULTS, PAGES } from '../../lib/defaults'

const TABS = ['Overview', 'Review queue', 'Songs', 'Playlists', 'Users', 'Messages', 'Reports', 'Categories', 'Site content', 'Activity', 'Backup', 'Account']

// Removes an account completely: its files, then the login (the database removes the profile, songs and messages with it).
async function deleteAccount(profile, me) {
  if (profile.id === me.id) { window.alert('You cannot delete your own account.'); return false }
  if (profile.role === 'admin') { window.alert('Remove administrator rights first, then delete the account.'); return false }
  const typed = window.prompt('This permanently deletes the account of "' + profile.display_name + '", all of their songs, pictures and messages. It cannot be undone.\n\nType the name exactly to confirm:')
  if (typed === null) return false
  if (typed.trim() !== profile.display_name.trim()) { window.alert('The name did not match, so nothing was deleted.'); return false }
  try {
    for (const bucket of ['audio', 'covers', 'avatars']) {
      for (let n = 0; n < 5; n++) {
        const { data: files } = await supabase.storage.from(bucket).list(profile.id, { limit: 1000 })
        if (!files || files.length === 0) break
        await supabase.storage.from(bucket).remove(files.map((f) => profile.id + '/' + f.name))
        if (files.length < 1000) break
      }
    }
    const { error } = await supabase.rpc('admin_delete_user', { p_user: profile.id })
    if (error) throw error
    await writeLog(me, null, 'user_deleted', 'Account deleted: ' + profile.display_name)
    return true
  } catch (x) {
    window.alert('Could not delete the account: ' + friendlyError(x))
    return false
  }
}

// Sets a temporary password for an artist who is locked out. Passwords themselves can never be read.
async function setTempPassword(profile, me) {
  if (!window.confirm('Set a new temporary password for "' + profile.display_name + '"? Their old password will stop working. Do this only when they have asked you to.')) return null
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/admin/password', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (session?.access_token || '') }, body: JSON.stringify({ userId: profile.id }) })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error || 'Could not set the password.')
  await writeLog(me, null, 'password_set_by_admin', 'Temporary password set for: ' + profile.display_name)
  return j.password
}

async function writeLog(me, songId, decision, reason) {
  await supabase.from('moderation_logs').insert({ song_id: songId, reviewer_id: me.id, decision, reason: reason || null })
}

export default function Admin() {
  const router = useRouter()
  const [me, setMe] = useState(null)
  const [tab, setTab] = useState('Overview')
  const [stale, setStale] = useState(false)
  const [composeTo, setComposeTo] = useState(null)
  const [uploadFor, setUploadFor] = useState(null)
  useEffect(() => {
    try { const l = localStorage.getItem('lwel_last_backup'); setStale(!l || Date.now() - new Date(l).getTime() > 7 * 864e5) } catch (e) {}
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const u = data.session?.user
      if (!u) return router.push('/login')
      const { data: p } = await supabase.from('profiles').select('*').eq('id', u.id).single()
      if (!p || p.role !== 'admin') return router.push('/dashboard')
      setMe(p)
    })
  }, [router])

  if (!me) return <p className="muted">Loading…</p>
  return (
    <div className="dash wide">
      <h1>Administrator</h1>
      <p className="muted">LWEL Music Hub control room. Signed in as {me.display_name}.</p>
      {stale && <div className="note">No backup downloaded in the last 7 days. <button className="mini-btn" onClick={() => setTab('Backup')}>Back up now</button></div>}
      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      {tab === 'Overview' && <Overview go={setTab} />}
      {tab === 'Review queue' && <Queue me={me} />}
      {tab === 'Songs' && <Songs me={me} uploadFor={uploadFor} clearUpload={() => setUploadFor(null)} />}
      {tab === 'Playlists' && <Playlists me={me} />}
      {tab === 'Users' && <Users me={me} onMessage={(u) => { setComposeTo(u); setTab('Messages') }} onUpload={(u) => { setUploadFor(u); setTab('Songs') }} />}
      {tab === 'Messages' && <Messages me={me} to={composeTo} />}
      {tab === 'Reports' && <Reports />}
      {tab === 'Categories' && <Categories />}
      {tab === 'Site content' && <SiteContent me={me} />}
      {tab === 'Activity' && <Activity />}
      {tab === 'Backup' && <Backup onDone={() => setStale(false)} />}
      {tab === 'Account' && <Account />}
    </div>
  )
}

function Overview({ go }) {
  const [s, setS] = useState(null)
  useEffect(() => {
    const run = () => {
    const head = { count: 'exact', head: true }
    const c = (q) => q.then((r) => r.count || 0)
    Promise.all([
      c(supabase.from('songs').select('id', head).eq('status', 'pending')),
      c(supabase.from('songs').select('id', head).eq('status', 'approved')),
      c(supabase.from('profiles').select('id', head).neq('role', 'admin')),
      c(supabase.from('rights_reports').select('id', head).eq('status', 'open')),
      c(supabase.from('songs').select('id', head).gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString())),
      supabase.from('songs').select('views,plays,downloads').eq('status', 'approved').then((r) => r.data || [])
    ]).then(([pending, approved, users, reports, recent, rows]) => {
      const sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0)
      setS({ pending, approved, users, reports, recent, views: sum('views'), plays: sum('plays'), downloads: sum('downloads') })
    })
    }
    run()
    const t = setInterval(() => { if (!document.hidden) run() }, 10000)
    return () => clearInterval(t)
  }, [])
  if (!s) return <p className="muted">Loading…</p>
  const Card = ({ n, label, to }) => (
    <button className="statbtn" onClick={() => to && go(to)} disabled={!to}><b>{n}</b><span>{label}</span></button>
  )
  return (
    <>
    <div className="stats four">
      <Card n={s.pending} label="Waiting for review" to="Review queue" />
      <Card n={s.reports} label="Open copyright reports" to="Reports" />
      <Card n={s.recent} label="New songs this week" to="Songs" />
      <Card n={s.approved} label="Published songs" to="Songs" />
      <Card n={s.users} label="Artist accounts" to="Users" />
      <Card n={s.views} label="Views" />
      <Card n={s.plays} label="Plays" />
      <Card n={s.downloads} label="Downloads" />
    </div>
    <h3 className="charttitle">Growth over time, all songs</h3>
    <StatsChart />
    </>
  )
}

function Queue({ me }) {
  const [rows, setRows] = useState(null)
  const [reason, setReason] = useState({})
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    supabase.from('songs')
      .select('id,title,description,credits,language,created_at,rights_confirmed,owner_id,audio_key,cover_key,profiles(display_name),categories(name)')
      .eq('status', 'pending').order('created_at').then(({ data }) => setRows(data || []))
  }, [])
  useEffect(() => { load() }, [load])

  async function decide(s, status) {
    setErr('')
    const r = (reason[s.id] || '').trim()
    if (status === 'rejected' && !r) return setErr('Write a reason first, so the artist knows what to fix.')
    const { error } = await supabase.from('songs').update({ status, rejection_reason: status === 'rejected' ? r : null }).eq('id', s.id)
    if (error) return setErr(error.message)
    await writeLog(me, s.id, status, r)
    load()
  }

  if (!rows) return <p className="muted">Loading…</p>
  if (rows.length === 0) return <p className="note">Nothing is waiting for review.</p>
  return (
    <div>
      <p className="muted">Check the audio, details, artwork and rights before approving.</p>
      {err && <p className="error" role="alert">{err}</p>}
      {rows.map((s) => (
        <div className="item" key={s.id}>
          <h3>{s.title}</h3>
          <p className="muted small">
            by <Link className="link" href={`/artist/${s.owner_id}`}>{s.profiles?.display_name}</Link> · {s.categories?.name || 'No category'} · {s.language || 'Language not set'} · sent {new Date(s.created_at).toLocaleDateString()}
          </p>
          {s.audio_key && <AudioPreview path={s.audio_key} />}
          <p>{s.description || 'No description.'}</p>
          {s.credits && <p className="muted small">Credits: {s.credits}</p>}
          <p className="small">{s.rights_confirmed ? 'Rights declaration confirmed by the artist.' : 'No rights declaration!'}</p>
          <textarea rows={2} placeholder="Reason (required only if you reject)" value={reason[s.id] || ''} onChange={(e) => setReason({ ...reason, [s.id]: e.target.value })} />
          <div className="acts">
            <button className="btn" onClick={() => decide(s, 'approved')}>Approve and publish</button>
            <button className="btn ghost" onClick={() => decide(s, 'rejected')}>Return to artist</button>
          </div>
        </div>
      ))}
    </div>
  )
}

function Songs({ me, uploadFor, clearUpload }) {
  const [filter, setFilter] = useState('approved')
  const [editing, setEditing] = useState(null)
  const [creating, setCreating] = useState(null)
  const [coverBusy, setCoverBusy] = useState(false)
  const [coverNote, setCoverNote] = useState('')
  useEffect(() => { if (uploadFor) { setCreating(uploadFor); clearUpload() } }, [uploadFor, clearUpload])
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    setRows(null)
    supabase.from('songs').select('*,profiles(display_name)')
      .eq('status', filter).order('created_at', { ascending: false }).limit(100).then(({ data }) => setRows(data || []))
  }, [filter])
  useEffect(() => { load() }, [load])

  async function setStatus(s, status) {
    setErr('')
    const { error } = await supabase.from('songs').update({ status }).eq('id', s.id)
    if (error) return setErr(error.message)
    await writeLog(me, s.id, status, null)
    load()
  }
  async function makeMissingCovers() {
    if (!window.confirm('Create a cover from the title and the artist profile picture for every song that has no cover?')) return
    setCoverBusy(true); setCoverNote('Looking for songs without a cover…')
    try {
      const { data: list } = await supabase.from('songs').select('id,title,owner_id,description,categories(name),profiles(display_name,avatar_url)').is('cover_key', null).limit(200)
      let done = 0
      for (const s of list || []) {
        const blob = await generateCover({ title: s.title, artist: s.profiles?.display_name, photoUrl: s.profiles?.avatar_url, meaning: [s.description, s.categories?.name].filter(Boolean).join(' ') })
        const key = `${s.owner_id}/${s.id}-${Date.now()}.jpg`
        await uploadFile('covers', key, blob, 'image/jpeg')
        const { error } = await supabase.from('songs').update({ cover_key: key }).eq('id', s.id)
        if (error) throw error
        done++; setCoverNote(`Created ${done} of ${list.length}…`)
      }
      await writeLog(me, null, 'covers_created', 'Automatic covers created: ' + done)
      setCoverNote(done ? `Done. ${done} cover${done === 1 ? '' : 's'} created.` : 'Every song already has a cover.')
      load()
    } catch (x) { setCoverNote('Stopped: ' + friendlyError(x)) }
    setCoverBusy(false)
  }
  async function toggleFeatured(s) {
    setErr('')
    const { error } = await supabase.from('songs').update({ featured: !s.featured }).eq('id', s.id)
    if (error) return setErr(error.message)
    await writeLog(me, s.id, s.featured ? 'unfeatured' : 'featured', null)
    load()
  }
  async function remove(s) {
    if (!window.confirm('Permanently delete "' + s.title + '"? This cannot be undone.')) return
    if (s.audio_key) await supabase.storage.from('audio').remove([s.audio_key])
    if (s.cover_key) await supabase.storage.from('covers').remove([s.cover_key])
    const { error } = await supabase.from('songs').delete().eq('id', s.id)
    if (error) setErr(error.message)
    else load()
  }

  return (
    <div>
      <div className="acts">
        <button className="btn" onClick={() => { setEditing(null); setCreating(true) }}>Upload a song for an artist</button>
        <button className="btn ghost" onClick={makeMissingCovers} disabled={coverBusy}>{coverBusy ? 'Creating covers…' : 'Create covers for songs that have none'}</button>
      </div>
      {coverNote && <p className="muted small" role="status">{coverNote}</p>}
      <label className="inline">Show
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="approved">Published</option>
          <option value="pending">Waiting for review</option>
          <option value="rejected">Returned</option>
          <option value="unpublished">Unpublished</option>
        </select>
      </label>
      {err && <p className="error" role="alert">{err}</p>}
      {creating && <SongForm me={me} owner={creating === true ? null : creating} onDone={() => { setCreating(null); load() }} />}
      {editing && <SongForm me={me} song={editing} onDone={() => { setEditing(null); load() }} />}
      {!rows ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="note">No songs here.</p> : (
        <div className="tablewrap"><table>
          <thead><tr><th>Song</th><th>Artist</th><th>Views</th><th>Plays</th><th>Downloads</th><th></th></tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id}>
              <td>{s.featured ? '★ ' : ''}<Link className="link" href={`/song/${s.id}`}>{s.title}</Link></td>
              <td>{s.profiles?.display_name}</td><td>{s.views}</td><td>{s.plays}</td><td>{s.downloads}</td>
              <td className="rowacts">
                <button className="mini-btn" onClick={() => { setEditing(s); window.scrollTo(0, 0) }}>Edit</button>
                {s.status === 'approved' && <button className="mini-btn" onClick={() => toggleFeatured(s)}>{s.featured ? 'Unfeature' : 'Feature'}</button>}
                {s.status === 'approved' && <button className="mini-btn" onClick={() => setStatus(s, 'unpublished')}>Unpublish</button>}
                {s.status === 'unpublished' && <button className="mini-btn" onClick={() => setStatus(s, 'approved')}>Republish</button>}
                <button className="mini-btn danger" onClick={() => remove(s)}>Delete</button>
              </td>
            </tr>))}
          </tbody></table></div>
      )}
    </div>
  )
}

function Users({ me, onMessage, onUpload }) {
  const [rows, setRows] = useState(null)
  const [emails, setEmails] = useState({})
  const [phones, setPhones] = useState({})
  const [editing, setEditing] = useState(null)
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    supabase.from('profiles').select('id,display_name,profile_type,role,suspended,created_at,bio,location,avatar_url')
      .order('display_name').limit(500).then(({ data }) => setRows(data || []))
    supabase.rpc('admin_list_users').then(({ data }) => { const m = {}; (data || []).forEach((u) => { m[u.id] = u }); setEmails(m) })
    supabase.from('profile_contacts').select('id,phone').then(({ data }) => { const m = {}; (data || []).forEach((c) => { m[c.id] = c.phone }); setPhones(m) })
  }, [])
  useEffect(() => { load() }, [load])

  async function change(u, patch, question) {
    if (!window.confirm(question)) return
    setErr('')
    const { error } = await supabase.from('profiles').update(patch).eq('id', u.id)
    if (error) setErr(error.message)
    else load()
  }
  if (!rows) return <p className="muted">Loading…</p>
  const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }
  return (
    <div>
      <p className="muted">Suspended accounts cannot submit new songs. Administrators cannot submit songs either.</p>
      {err && <p className="error" role="alert">{err}</p>}
      {editing && <ProfileEditor me={me} profile={editing} onUpload={onUpload} onDone={() => { setEditing(null); load() }} />}
      <div className="tablewrap"><table>
        <thead><tr><th>Name</th><th>Type</th><th>Joined</th><th>Status</th><th>Email</th><th>Email confirmed</th><th>Phone</th><th></th></tr></thead>
        <tbody>{rows.map((u) => (
          <tr key={u.id}>
            <td><Link className="link" href={`/artist/${u.id}`}>{u.display_name}</Link></td>
            <td>{u.role === 'admin' ? 'Administrator' : TYPES[u.profile_type]}</td>
            <td>{new Date(u.created_at).toLocaleDateString()}</td>
            <td>{u.suspended ? 'Suspended' : 'Active'}</td>
            <td>{emails[u.id]?.email || '—'}</td>
            <td>{emails[u.id] ? (emails[u.id].confirmed ? 'Yes' : 'No') : '—'}</td>
            <td>{phones[u.id] || '—'}</td>
            <td className="rowacts">
              <button className="mini-btn" onClick={() => { setEditing(u); window.scrollTo(0, 0) }}>Edit</button>
              <button className="mini-btn" onClick={() => onMessage(u)}>Message</button>
              {phones[u.id] && <a className="mini-btn" href={'https://wa.me/' + phones[u.id].replace(/\D/g, '')} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
              {emails[u.id]?.email && <a className="mini-btn" href={'mailto:' + emails[u.id].email}>Email</a>}
              {u.id !== me.id && u.role !== 'admin' && (
                <button className="mini-btn" onClick={() => change(u, { suspended: !u.suspended }, (u.suspended ? 'Reactivate ' : 'Suspend ') + u.display_name + '?')}>
                  {u.suspended ? 'Reactivate' : 'Suspend'}
                </button>)}
              {u.id !== me.id && (
                <button className="mini-btn" onClick={() => change(u, { role: u.role === 'admin' ? 'contributor' : 'admin' }, u.role === 'admin' ? 'Remove administrator rights from ' + u.display_name + '?' : 'Make ' + u.display_name + ' an administrator? They will be able to publish, delete and manage accounts.')}>
                  {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
                </button>)}
              {u.id !== me.id && u.role !== 'admin' && (
                <button className="mini-btn danger" onClick={async () => { if (await deleteAccount(u, me)) load() }}>Delete</button>)}
            </td>
          </tr>))}
        </tbody></table></div>
    </div>
  )
}

function Reports() {
  const [rows, setRows] = useState(null)
  const load = useCallback(() => {
    supabase.from('rights_reports').select('*, songs(title)').order('created_at', { ascending: false }).limit(100).then(({ data }) => setRows(data || []))
  }, [])
  useEffect(() => { load() }, [load])
  async function setStatus(r, status) {
    await supabase.from('rights_reports').update({ status }).eq('id', r.id)
    load()
  }
  if (!rows) return <p className="muted">Loading…</p>
  if (rows.length === 0) return <p className="note">No copyright reports.</p>
  return (
    <div>{rows.map((r) => (
      <div className="item" key={r.id}>
        <h3>{r.songs?.title ? <Link className="link" href={`/song/${r.song_id}`}>{r.songs.title}</Link> : (r.song_title ? r.song_title + ' (removed)' : 'Song removed')}</h3>
        <p className="muted small">From {r.reporter_name} ({r.reporter_email}) · {new Date(r.created_at).toLocaleDateString()}</p>
        <p>{r.details}</p>
        <label className="inline">Status
          <select value={r.status} onChange={(e) => setStatus(r, e.target.value)}>
            <option value="open">Open</option><option value="reviewing">Reviewing</option><option value="resolved">Resolved</option>
          </select>
        </label>
        <p className="muted small">To take the song down, use Songs, then Unpublish.</p>
      </div>))}
    </div>
  )
}

function Categories() {
  const [rows, setRows] = useState(null)
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const load = useCallback(() => { supabase.from('categories').select('*').order('name').then(({ data }) => setRows(data || [])) }, [])
  useEffect(() => { load() }, [load])
  async function add(e) {
    e.preventDefault(); setErr('')
    const { error } = await supabase.from('categories').insert({ name: name.trim() })
    if (error) return setErr(error.message)
    setName(''); load()
  }
  async function remove(c) {
    if (!window.confirm('Delete category "' + c.name + '"?')) return
    const { error } = await supabase.from('categories').delete().eq('id', c.id)
    if (error) setErr('Could not delete (it may be in use): ' + error.message)
    else load()
  }
  if (!rows) return <p className="muted">Loading…</p>
  return (
    <div>
      <form onSubmit={add} className="inlineform">
        <input required placeholder="New category" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn">Add</button>
      </form>
      {err && <p className="error" role="alert">{err}</p>}
      <ul className="plain">{rows.map((c) => (
        <li key={c.id}>{c.name} <button className="mini-btn danger" onClick={() => remove(c)}>Delete</button></li>))}
      </ul>
    </div>
  )
}

function Activity() {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    supabase.from('moderation_logs').select('id,decision,reason,created_at,songs(title),profiles(display_name)')
      .order('created_at', { ascending: false }).limit(50).then(({ data }) => setRows(data || []))
  }, [])
  if (!rows) return <p className="muted">Loading…</p>
  if (rows.length === 0) return <p className="note">No moderation activity yet.</p>
  return (
    <div className="tablewrap"><table>
      <thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Song</th><th>Reason</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.id}><td>{new Date(r.created_at).toLocaleString()}</td><td>{r.profiles?.display_name}</td><td>{r.decision}</td><td>{r.songs?.title || 'Deleted song'}</td><td>{r.reason || ''}</td></tr>))}
      </tbody></table></div>
  )
}

function Account() {
  const router = useRouter()
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  async function change(e) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: pw })
    setMsg(error ? error.message : 'Password changed.')
    if (!error) setPw('')
  }
  return (
    <div>
      <form onSubmit={change} className="narrow">
        <PasswordInput label="New password (at least 8 characters)" minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        <button className="btn ghost">Change password</button>
      </form>
      {msg && <p className="muted" role="status">{msg}</p>}
      <p><button className="btn ghost" onClick={async () => { await supabase.auth.signOut(); router.push('/') }}>Sign out</button></p>
    </div>
  )
}

function SongForm({ me, song, owner, onDone }) {
  const editing = !!song
  const [f, setF] = useState({
    title: song?.title || '', language: song?.language || '', description: song?.description || '', credits: song?.credits || '',
    category_id: song?.category_id || '', release_date: song?.release_date || '', status: song?.status || 'approved',
    owner_id: song?.owner_id || owner?.id || ''
  })
  const [cats, setCats] = useState([])
  const [artists, setArtists] = useState([])
  const [audio, setAudio] = useState(null)
  const [cover, setCover] = useState(null)
  const [rights, setRights] = useState(editing)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    supabase.from('categories').select('*').order('name').then(({ data }) => setCats(data || []))
    supabase.from('profiles').select('id,display_name,role,avatar_url').neq('role', 'admin').order('display_name').then(({ data }) => setArtists(data || []))
  }, [])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  async function save(e) {
    e.preventDefault(); setErr('')
    if (!f.owner_id) return setErr('Choose the artist this song belongs to.')
    if (!editing && !audio) return setErr('Choose an MP3 file.')
    if (audio && !/\.mp3$/i.test(audio.name)) return setErr('Only MP3 files are accepted.')
    if (audio && audio.size > 20 * 1024 * 1024) return setErr('The audio file is larger than 20 MB.')
    if (!rights) return setErr('Please confirm that the artist has given permission for this song to be published.')
    setBusy(true)
    const uploaded = [], old = []
    try {
      const id = song?.id || crypto.randomUUID()
      let audioKey = song?.audio_key || null, coverKey = song?.cover_key || null
      if (audio) {
        await checkAudio(audio)
        const key = `${f.owner_id}/${id}-${Date.now()}.mp3`
        await uploadFile('audio', key, audio, 'audio/mpeg', setProgress)
        uploaded.push(['audio', key])
        if (audioKey) old.push(['audio', audioKey])
        audioKey = key
      }
      if (cover) {
        const blob = await toSquareJpeg(cover)
        const key = `${f.owner_id}/${id}-${Date.now()}.jpg`
        await uploadFile('covers', key, blob, 'image/jpeg')
        uploaded.push(['covers', key])
        if (coverKey) old.push(['covers', coverKey])
        coverKey = key
      }
      if (!cover && !coverKey) {
        const who = artists.find((a) => a.id === f.owner_id)
        const blob = await generateCover({ title: f.title.trim(), artist: who?.display_name, photoUrl: who?.avatar_url, meaning: [f.description, cats.find((c) => String(c.id) === String(f.category_id))?.name].filter(Boolean).join(' ') })
        const key = `${f.owner_id}/${id}-${Date.now()}.jpg`
        await uploadFile('covers', key, blob, 'image/jpeg')
        uploaded.push(['covers', key])
        coverKey = key
      }
      const row = {
        title: f.title.trim(), category_id: f.category_id || null, language: f.language || null, release_date: f.release_date || null,
        description: f.description || null, credits: f.credits || null, audio_key: audioKey, cover_key: coverKey, status: f.status, owner_id: f.owner_id
      }
      const { error } = editing
        ? await supabase.from('songs').update(row).eq('id', id)
        : await supabase.from('songs').insert({ ...row, id, rights_confirmed: true })
      if (error) throw error
      for (const [bucket, key] of old) await supabase.storage.from(bucket).remove([key])
      const who = artists.find((a) => a.id === f.owner_id)?.display_name || 'artist'
      await writeLog(me, id, editing ? 'edited' : 'uploaded_for_artist', (editing ? 'Song edited by administrator' : 'Uploaded by administrator for ' + who) + ': ' + row.title)
      onDone()
    } catch (x) {
      for (const [bucket, key] of uploaded) await supabase.storage.from(bucket).remove([key])
      setErr(friendlyError(x))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="item" onSubmit={save}>
      <h3>{editing ? 'Edit song' : 'Upload a song for an artist'}</h3>
      <label>Artist or group
        <select required value={f.owner_id} onChange={set('owner_id')}>
          <option value="">Choose…</option>
          {artists.map((a) => <option key={a.id} value={a.id}>{a.display_name}</option>)}
        </select>
      </label>
      <label>Title<input required maxLength={200} value={f.title} onChange={set('title')} /></label>
      <label>{editing ? 'Replace the audio file (optional, MP3 up to 20 MB)' : 'Audio file (MP3 up to 20 MB)'}<input type="file" accept=".mp3,audio/mpeg" onChange={(e) => setAudio(e.target.files?.[0] || null)} /></label>
      <label>{editing ? 'Replace the cover picture (optional)' : 'Cover picture (optional)'}<input type="file" accept="image/*" onChange={(e) => setCover(e.target.files?.[0] || null)} /></label>
      <label>Category<select value={f.category_id} onChange={set('category_id')}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Language<input value={f.language} onChange={set('language')} /></label>
      <label>Release date<input type="date" value={f.release_date} onChange={set('release_date')} /></label>
      <label>Description<textarea rows={3} maxLength={4000} value={f.description} onChange={set('description')} /></label>
      <label>Credits<textarea rows={2} maxLength={2000} value={f.credits} onChange={set('credits')} /></label>
      <label>Status
        <select value={f.status} onChange={set('status')}>
          <option value="approved">Published</option><option value="pending">Waiting for review</option>
          <option value="rejected">Returned</option><option value="unpublished">Unpublished</option>
        </select>
      </label>
      {!editing && (
        <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
          <span>I confirm that the artist has given LWEL permission to publish this song, and that they accepted the Contributor agreement.</span></label>
      )}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="acts"><button className="btn" disabled={busy}>{busy ? (progress > 0 && progress < 100 ? `Uploading… ${progress}%` : 'Saving…') : editing ? 'Save changes' : 'Upload and save'}</button><button type="button" className="btn ghost" onClick={onDone}>Cancel</button></div>
    </form>
  )
}

function ProfileEditor({ me, profile, onDone, onUpload }) {
  const [f, setF] = useState({ display_name: profile.display_name || '', profile_type: profile.profile_type, location: profile.location || '', bio: profile.bio || '' })
  const [phone, setPhone] = useState('')
  const [avatar, setAvatar] = useState(profile.avatar_url)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [tempPw, setTempPw] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  useEffect(() => { supabase.from('profile_contacts').select('phone').eq('id', profile.id).maybeSingle().then(({ data }) => setPhone(data?.phone || '')) }, [profile.id])

  async function save(e) {
    e.preventDefault(); setErr(''); setMsg('')
    const np = phone.trim() ? normalizePhone(phone) : null
    if (phone.trim() && !np) return setErr('That phone number does not look right. Example: +256 7XX XXX XXX or 07XX XXX XXX.')
    const { error } = await supabase.from('profiles').update(f).eq('id', profile.id)
    if (error) return setErr(error.message)
    const { error: ce } = await supabase.from('profile_contacts').upsert({ id: profile.id, phone: np, updated_at: new Date().toISOString() })
    if (ce) return setErr(ce.message)
    await writeLog(me, null, 'profile_edited', 'Profile edited: ' + f.display_name)
    onDone()
  }
  async function pickPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setErr(''); setMsg('Uploading…')
    try {
      if (!file.type.startsWith('image/')) throw new Error('Please choose a picture.')
      const blob = await toSquareJpeg(file, 400)
      const path = `${profile.id}/avatar.jpg`
      const up = await supabase.storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
      if (up.error) throw up.error
      const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now()
      const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', profile.id)
      if (error) throw error
      setAvatar(url); setMsg('Photo updated.')
      await writeLog(me, null, 'profile_edited', 'Photo changed: ' + profile.display_name)
    } catch (x) { setMsg(''); setErr(x.message || 'Could not upload the picture.') }
  }
  async function removePhoto() {
    const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', profile.id)
    if (error) return setErr(error.message)
    setAvatar(null); setMsg('Photo removed.')
    await writeLog(me, null, 'profile_edited', 'Photo removed: ' + profile.display_name)
  }

  return (
    <form className="item" onSubmit={save}>
      <h3>Edit account: {profile.display_name}</h3>
      <div className="picrow">
        <Avatar profile={{ display_name: f.display_name || '?', avatar_url: avatar }} size={90} />
        <div>
          <label className="btn ghost filebtn">Change photo<input type="file" accept="image/*" onChange={pickPhoto} hidden /></label>
          {avatar && <button type="button" className="btn ghost" onClick={removePhoto}>Remove photo</button>}
        </div>
      </div>
      <label>Name<input required value={f.display_name} onChange={set('display_name')} /></label>
      <label>Type<select value={f.profile_type} onChange={set('profile_type')}><option value="solo">Solo artist</option><option value="choir">Choir</option><option value="group">Singing group</option></select></label>
      <label>Location<input value={f.location} onChange={set('location')} /></label>
      <label>WhatsApp or phone number (private)<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+256 7XX XXX XXX" /></label>
      <label>Biography<textarea rows={4} value={f.bio} onChange={set('bio')} /></label>
      {err && <p className="error" role="alert">{err}</p>}
      {msg && <p className="muted" role="status">{msg}</p>}
      {tempPw && (
        <div className="note" role="status">
          <p><b>Temporary password (shown only once):</b> <code className="pwbox">{tempPw}</code> <button type="button" className="mini-btn" onClick={() => navigator.clipboard && navigator.clipboard.writeText(tempPw)}>Copy</button></p>
          <p className="muted small">Give it to the artist privately, for example on WhatsApp, and ask them to sign in and change it under Account and password.</p>
        </div>
      )}
      <p className="muted small">Passwords can never be read by anyone. If an artist is locked out, set a temporary password below, or use Supabase, Authentication, Users, to change the email address.</p>
      <div className="acts">
        <button className="btn">Save changes</button>
        {profile.role !== 'admin' && <button type="button" className="btn ghost" onClick={() => onUpload(profile)}>Upload a song for this account</button>}
        <button type="button" className="btn ghost" onClick={onDone}>Cancel</button>
      </div>
      {profile.role !== 'admin' && (
        <div className="acts danger-zone">
          <button type="button" className="btn ghost" onClick={async () => { setErr(''); try { const pw = await setTempPassword(profile, me); if (pw) setTempPw(pw) } catch (x) { setErr(x.message) } }}>Set a temporary password</button>
          <button type="button" className="btn ghost danger-btn" onClick={async () => { if (await deleteAccount(profile, me)) onDone() }}>Delete this account</button>
        </div>
      )}
    </form>
  )
}

function ContentField({ label, initial, rows, onSave, starter }) {
  const [v, setV] = useState(initial)
  return (
    <div className="item">
      <label>{label}{rows ? <textarea rows={rows} value={v} onChange={(e) => setV(e.target.value)} /> : <input value={v} onChange={(e) => setV(e.target.value)} />}</label>
      <div className="acts">
        <button className="btn" onClick={() => onSave(v)}>Save</button>
        {starter !== undefined && <button className="btn ghost" onClick={() => setV(starter)}>Restore starter text</button>}
      </div>
    </div>
  )
}

function SiteContent({ me }) {
  const [vals, setVals] = useState(null)
  const [page, setPage] = useState('about')
  const [msg, setMsg] = useState('')
  useEffect(() => {
    supabase.from('site_content').select('key,value').then(({ data }) => {
      const m = {}; (data || []).forEach((r) => { m[r.key] = r.value }); setVals(m)
    })
  }, [])
  if (!vals) return <p className="muted">Loading…</p>
  const get = (k) => (vals[k] !== undefined ? vals[k] : DEFAULTS[k] || '')
  const pkey = 'page_' + (page === 'contributor-agreement' ? 'contributor' : page)
  const save = (k) => async (v) => {
    setMsg('')
    const { error } = await supabase.from('site_content').upsert({ key: k, value: v, updated_at: new Date().toISOString(), updated_by: me.id })
    if (error) return setMsg('Could not save: ' + error.message)
    setVals({ ...vals, [k]: v })
    await writeLog(me, null, 'site_content', 'Edited ' + k)
    setMsg('Saved. The public site now shows the new text.')
  }
  return (
    <div>
      <PublishMode me={me} />
      <h2>Homepage</h2>
      <ContentField label="Headline" initial={get('home_headline')} onSave={save('home_headline')} />
      <ContentField label="Introduction" initial={get('home_intro')} rows={3} onSave={save('home_intro')} />
      <ContentField label="Announcement banner (leave empty to hide it)" initial={get('announcement')} onSave={save('announcement')} />
      <h2>Footer</h2>
      <ContentField label="Footer line (shown at the bottom of every page)" initial={get('footer_text')} onSave={save('footer_text')} />
      <ContentField label="Footer contact line" initial={get('footer_contact')} rows={2} onSave={save('footer_contact')} />
      <h2>Pages</h2>
      <label className="inline">Page
        <select value={page} onChange={(e) => setPage(e.target.value)}>{PAGES.map((p) => <option key={p.slug} value={p.slug}>{p.title}</option>)}</select>
      </label>
      <p className="muted small">Start a heading with ## and leave a blank line between paragraphs.</p>
      <ContentField key={page} label="Page text" initial={get(pkey)} rows={16} starter={DEFAULTS[pkey]} onSave={save(pkey)} />
      {msg && <p className="muted" role="status">{msg}</p>}
    </div>
  )
}

function AudioPreview({ path }) {
  const [url, setUrl] = useState(null)
  useEffect(() => { supabase.storage.from('audio').createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl || null)) }, [path])
  return url ? <audio className="audioel" controls preload="none" src={url} /> : <p className="muted small">Loading audio…</p>
}

function PublishMode({ me }) {
  const [mode, setMode] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('site_content').select('value').eq('key', 'auto_publish').maybeSingle().then(({ data }) => setMode(data?.value === 'on' ? 'on' : 'off')) }, [])
  async function change(v) {
    setMsg('')
    const { error } = await supabase.from('site_content').upsert({ key: 'auto_publish', value: v, updated_at: new Date().toISOString(), updated_by: me.id })
    if (error) return setMsg('Could not save: ' + error.message)
    setMode(v)
    await writeLog(me, null, 'site_content', 'Publishing mode: ' + (v === 'on' ? 'publish immediately' : 'review first'))
    setMsg('Saved. New uploads will ' + (v === 'on' ? 'publish immediately.' : 'wait in the Review queue.'))
  }
  if (!mode) return null
  return (
    <div className="item">
      <h3>Publishing mode</h3>
      <label className="inline">New songs
        <select value={mode} onChange={(e) => change(e.target.value)}>
          <option value="on">Publish immediately</option>
          <option value="off">Wait for administrator review</option>
        </select>
      </label>
      <p className="muted small">You can unpublish or delete any song from the Songs tab at any time, whichever mode is chosen.</p>
      {msg && <p className="muted" role="status">{msg}</p>}
    </div>
  )
}

const BACKUP_TABLES = ['profiles', 'categories', 'songs', 'site_content', 'moderation_logs', 'rights_reports', 'playlists', 'playlist_songs', 'profile_contacts', 'messages']

function Backup({ onDone }) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(null)
  useEffect(() => { try { setLast(localStorage.getItem('lwel_last_backup')) } catch (e) {} }, [])
  async function run() {
    setBusy(true); setMsg('Preparing your backup…')
    try {
      const out = { app: 'LWEL Music Hub', created_at: new Date().toISOString(), tables: {} }
      for (const t of BACKUP_TABLES) {
        let all = [], from = 0
        for (;;) {
          const { data, error } = await supabase.from(t).select('*').range(from, from + 999)
          if (error) throw new Error(t + ': ' + error.message)
          all = all.concat(data)
          if (data.length < 1000) break
          from += 1000
        }
        out.tables[t] = all
      }
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = 'lwel-backup-' + new Date().toISOString().slice(0, 10) + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      const now = new Date().toISOString()
      try { localStorage.setItem('lwel_last_backup', now) } catch (e) {}
      setLast(now); onDone()
      setMsg('Backup downloaded. Store the file somewhere safe, away from this computer too (for example Google Drive or a USB drive).')
    } catch (e) {
      setMsg('Backup failed: ' + e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="item">
      <h3>Download a backup</h3>
      <p>This saves all profiles, songs, categories, site text, activity log and copyright reports into one file. Do it at least once a week, and before making big changes.</p>
      <p className="muted small">Last backup on this computer: {last ? new Date(last).toLocaleString() : 'never'}</p>
      <div className="acts"><button className="btn" onClick={run} disabled={busy}>{busy ? 'Working…' : 'Download backup now'}</button></div>
      {msg && <p className="muted" role="status">{msg}</p>}
      <p className="muted small">This file does not include the audio files themselves, nor account passwords (Supabase keeps those separately). Artists should keep their original recordings.</p>
    </div>
  )
}

function Playlists({ me }) {
  const [rows, setRows] = useState(null)
  const [editing, setEditing] = useState(null)
  const [title, setTitle] = useState('')
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    supabase.from('playlists').select('*, playlist_songs(song_id)').order('position').then(({ data }) => setRows(data || []))
  }, [])
  useEffect(() => { load() }, [load])

  async function create(e) {
    e.preventDefault(); setErr('')
    const pos = rows.reduce((m, r) => Math.max(m, r.position), 0) + 1
    const { data, error } = await supabase.from('playlists').insert({ title: title.trim(), position: pos }).select().single()
    if (error) return setErr(error.message)
    setTitle('')
    await writeLog(me, null, 'playlist', 'Created playlist: ' + data.title)
    setEditing(data); load()
  }
  async function toggle(r) {
    await supabase.from('playlists').update({ published: !r.published, updated_at: new Date().toISOString() }).eq('id', r.id)
    load()
  }
  async function move(i, d) {
    const a = rows[i], b = rows[i + d]
    if (!b) return
    await supabase.from('playlists').update({ position: b.position }).eq('id', a.id)
    await supabase.from('playlists').update({ position: a.position }).eq('id', b.id)
    load()
  }
  async function remove(r) {
    if (!window.confirm('Delete the playlist "' + r.title + '"? The songs themselves stay on the site.')) return
    const { error } = await supabase.from('playlists').delete().eq('id', r.id)
    if (error) return setErr(error.message)
    await writeLog(me, null, 'playlist', 'Deleted playlist: ' + r.title)
    load()
  }

  if (!rows) return <p className="muted">Loading…</p>
  if (editing) return <PlaylistEditor me={me} playlist={editing} onDone={() => { setEditing(null); load() }} />
  return (
    <div>
      <form onSubmit={create} className="inlineform">
        <input required maxLength={120} placeholder="New playlist name, e.g. Sabbath morning" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button className="btn">Create</button>
      </form>
      {err && <p className="error" role="alert">{err}</p>}
      {rows.length === 0 ? <p className="note">No playlists yet. Create the first one above.</p> : (
        <ul className="plain">
          {rows.map((r, i) => (
            <li key={r.id}>
              <span>{r.title} <span className="muted small">· {r.playlist_songs.length} songs · {r.published ? 'Visible' : 'Hidden'}</span></span>
              <span className="rowacts">
                <button className="mini-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button className="mini-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down">↓</button>
                <button className="mini-btn" onClick={() => setEditing(r)}>Edit</button>
                <button className="mini-btn" onClick={() => toggle(r)}>{r.published ? 'Hide' : 'Show'}</button>
                <button className="mini-btn danger" onClick={() => remove(r)}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PlaylistEditor({ playlist, onDone }) {
  const [f, setF] = useState({ title: playlist.title, description: playlist.description || '' })
  const [items, setItems] = useState(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [msg, setMsg] = useState('')
  const loadItems = useCallback(() => {
    supabase.from('playlist_songs').select('position,songs(id,title,status,profiles(display_name))').eq('playlist_id', playlist.id).order('position')
      .then(({ data }) => setItems((data || []).filter((x) => x.songs)))
  }, [playlist.id])
  useEffect(() => { loadItems() }, [loadItems])
  const touch = () => supabase.from('playlists').update({ updated_at: new Date().toISOString() }).eq('id', playlist.id).then(() => {})
  const upd = (sid, pos) => supabase.from('playlist_songs').update({ position: pos }).eq('playlist_id', playlist.id).eq('song_id', sid)

  async function saveInfo(e) {
    e.preventDefault()
    const { error } = await supabase.from('playlists').update({ title: f.title.trim(), description: f.description || null, updated_at: new Date().toISOString() }).eq('id', playlist.id)
    setMsg(error ? error.message : 'Saved.')
  }
  async function search(e) {
    e.preventDefault()
    let query = supabase.from('songs').select('id,title,profiles(display_name)').eq('status', 'approved').not('audio_key', 'is', null)
    if (q.trim()) query = query.ilike('title', '%' + q.trim() + '%')
    const { data } = await query.order('created_at', { ascending: false }).limit(10)
    setResults(data || [])
  }
  async function add(s) {
    const pos = (items || []).reduce((m, x) => Math.max(m, x.position), 0) + 1
    const { error } = await supabase.from('playlist_songs').insert({ playlist_id: playlist.id, song_id: s.id, position: pos })
    if (error) setMsg(error.message); else { touch(); loadItems() }
  }
  async function move(i, d) {
    const a = items[i], b = items[i + d]
    if (!b) return
    await upd(a.songs.id, b.position)
    await upd(b.songs.id, a.position)
    touch(); loadItems()
  }
  async function remove(s) {
    await supabase.from('playlist_songs').delete().eq('playlist_id', playlist.id).eq('song_id', s.id)
    touch(); loadItems()
  }
  const inList = (id) => (items || []).some((x) => x.songs.id === id)

  return (
    <div>
      <p><button className="btn ghost" onClick={onDone}>‹ Back to playlists</button></p>
      <form className="item" onSubmit={saveInfo}>
        <h3>Playlist details</h3>
        <label>Name<input required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>Short description (optional)<textarea rows={2} maxLength={500} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div className="acts"><button className="btn">Save details</button></div>
        {msg && <p className="muted" role="status">{msg}</p>}
      </form>

      <h3 className="charttitle">Songs in this playlist</h3>
      {!items ? <p className="muted">Loading…</p> : items.length === 0 ? <p className="note">No songs yet. Search below and add some.</p> : (
        <ol className="plain">
          {items.map((x, i) => (
            <li key={x.songs.id}>
              <span>{i + 1}. {x.songs.title} <span className="muted small">· {x.songs.profiles?.display_name}{x.songs.status !== 'approved' ? ' · not published, hidden from the public' : ''}</span></span>
              <span className="rowacts">
                <button className="mini-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                <button className="mini-btn" onClick={() => move(i, 1)} disabled={i === items.length - 1} aria-label="Move down">↓</button>
                <button className="mini-btn danger" onClick={() => remove(x.songs)}>Remove</button>
              </span>
            </li>
          ))}
        </ol>
      )}

      <h3 className="charttitle">Add songs</h3>
      <form onSubmit={search} className="inlineform">
        <input placeholder="Search by song title (leave empty for the newest)" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn">Search</button>
      </form>
      <ul className="plain">
        {results.map((s) => (
          <li key={s.id}>
            <span>{s.title} <span className="muted small">· {s.profiles?.display_name}</span></span>
            {inList(s.id) ? <span className="muted small">In playlist</span> : <button className="mini-btn" onClick={() => add(s)}>Add</button>}
          </li>
        ))}
      </ul>
    </div>
  )
}

function Messages({ me, to }) {
  const [users, setUsers] = useState([])
  const [target, setTarget] = useState(to ? to.id : 'all')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [sent, setSent] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const loadSent = useCallback(() => {
    supabase.from('messages').select('id,subject,created_at,read_at,profiles!to_user(display_name)')
      .order('created_at', { ascending: false }).limit(50).then(({ data }) => setSent(data || []))
  }, [])
  useEffect(() => {
    supabase.from('profiles').select('id,display_name,role,suspended').order('display_name').then(({ data }) => setUsers(data || []))
    loadSent()
  }, [loadSent])

  async function send(e) {
    e.preventDefault(); setMsg('')
    const artists = users.filter((u) => u.role !== 'admin' && !u.suspended)
    const list = target === 'all' ? artists : users.filter((u) => u.id === target)
    if (list.length === 0) return setMsg('There is nobody to send this to.')
    if (target === 'all' && !window.confirm('Send this message to all ' + list.length + ' artists?')) return
    setBusy(true)
    const rows = list.map((u) => ({ to_user: u.id, subject: subject.trim(), body: body.trim(), sent_by: me.id }))
    const { error } = await supabase.from('messages').insert(rows)
    setBusy(false)
    if (error) return setMsg('Could not send: ' + error.message)
    await writeLog(me, null, 'message', (target === 'all' ? 'To all artists' : 'To ' + list[0].display_name) + ': ' + subject.trim())
    setSubject(''); setBody('')
    setMsg('Sent to ' + list.length + (list.length === 1 ? ' person.' : ' people.'))
    loadSent()
  }

  return (
    <div>
      <form className="item" onSubmit={send}>
        <h3>Send a message</h3>
        <label>To
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="all">All artists (not suspended)</option>
            {users.filter((u) => u.role !== 'admin').map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
          </select>
        </label>
        <label>Subject<input required maxLength={150} value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
        <label>Message<textarea required rows={6} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <p className="muted small">The message appears on the artist's dashboard, with a number on their dashboard button. For something urgent, also use the WhatsApp or Email buttons in the Users tab.</p>
        <div className="acts"><button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button></div>
        {msg && <p className="muted" role="status">{msg}</p>}
      </form>
      <h3 className="charttitle">Recent messages</h3>
      {!sent ? <p className="muted">Loading…</p> : sent.length === 0 ? <p className="note">No messages sent yet.</p> : (
        <div className="tablewrap"><table>
          <thead><tr><th>Sent</th><th>To</th><th>Subject</th><th>Seen</th></tr></thead>
          <tbody>{sent.map((m) => (
            <tr key={m.id}><td>{new Date(m.created_at).toLocaleString()}</td><td>{m.profiles?.display_name}</td><td>{m.subject}</td><td>{m.read_at ? 'Read' : 'Not yet'}</td></tr>))}
          </tbody></table></div>
      )}
    </div>
  )
}
