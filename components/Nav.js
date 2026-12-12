'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import AccountMenu from './AccountMenu'

const ICONS = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  discover: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M15.5 8.5l-2 5-5 2 2-5z'],
  users: ['M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2', 'M10 11a4 4 0 100-8 4 4 0 000 8z', 'M21 21v-2a4 4 0 00-3-3.9', 'M16 3.1a4 4 0 010 7.8'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  heart: ['M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z'],
  clock: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 7v5l3 2'],
  logout: ['M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  user: ['M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2', 'M12 11a4 4 0 100-8 4 4 0 000 8z'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  login: ['M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4', 'M10 17l5-5-5-5', 'M15 12H3'],
  info: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 16v-4', 'M12 8h.01'],
  search: ['M11 19a8 8 0 100-16 8 8 0 000 16z', 'M21 21l-4.3-4.3'],
  bell: ['M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 01-3.4 0']
}
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

const MAIN = [['Home', '/', 'home'], ['Discover', '/discover', 'discover'], ['Artists', '/artists', 'users'], ['Playlists', '/playlists', 'list'], ['Library', '/library', 'heart']]
const TOPLINKS = [['Discover', '/discover'], ['Trending', '/discover?sort=popular'], ['Playlists', '/playlists'], ['Artists', '/artists']]

export default function Nav() {
  const path = usePathname() || '/'
  const router = useRouter()
  const [user, setUser] = useState(null)
  const [me, setMe] = useState(null)
  const [unread, setUnread] = useState(0)
  const [q, setQ] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!user) { setMe(null); setUnread(0); return }
    let t
    supabase.from('profiles').select('role,display_name,avatar_url,profile_type').eq('id', user.id).maybeSingle().then(({ data }) => {
      setMe(data || null)
      if (!data || data.role === 'admin') return
      const count = () => supabase.from('messages').select('id', { count: 'exact', head: true }).is('read_at', null).then(({ count: c }) => setUnread(c || 0))
      count()
      t = setInterval(() => { if (!document.hidden) count() }, 60000)
    })
    return () => clearInterval(t)
  }, [user])

  const admin = me?.role === 'admin'
  const on = (href) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'))
  const account = user ? (admin ? ['Administrator', '/admin', 'shield'] : ['My dashboard', '/dashboard', 'user']) : null
  const bell = admin ? '/admin' : '/dashboard#messages'

  async function signOut() { await supabase.auth.signOut(); router.push('/') }

  function search(e) {
    e.preventDefault()
    const t = q.trim()
    router.push('/discover' + (t ? '?q=' + encodeURIComponent(t) : ''))
    window.dispatchEvent(new CustomEvent('lwel-search', { detail: { q: t } }))
  }

  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand"><img className="mini" src="/logo.jpg" alt="" />LW<b>E</b>L Music Hub</Link>
        <nav className="tb-links" aria-label="Top">
          {TOPLINKS.map(([label, href]) => {
            const base = href.split('?')[0]
            const active = label === 'Trending' ? false : on(base)
            return <Link key={href} href={href} className={'tb-link' + (active ? ' on' : '')} aria-current={active ? 'page' : undefined}>{label}</Link>
          })}
        </nav>
        <form className="tb-search" onSubmit={search} role="search">
          <Icon name="search" />
          <input type="search" placeholder="Search songs, artists…" aria-label="Search songs and artists" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <div className="tb-icons">
          {user ? (
            <>
              <Link href={bell} className="tb-bell" aria-label={unread > 0 ? `${unread} new messages` : 'Messages'}>
                <Icon name="bell" />{unread > 0 ? <span className="dotbadge">{unread}</span> : null}
              </Link>
              <AccountMenu user={user} me={me} unread={unread} />
            </>
          ) : (
            <>
              <Link className="small-link" href="/login">Sign in</Link>
              <Link className="btn small-btn" href="/register">Register</Link>
            </>
          )}
        </div>
      </header>

      <aside className="sidebar" aria-label="Main">
        <p className="side-head">Menu</p>
        <nav className="side-nav">
          {MAIN.slice(0, 4).map(([label, href, icon]) => (
            <Link key={href} href={href} className={'side-link' + (on(href) ? ' on' : '')} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} />{label}</Link>
          ))}
        </nav>
        <p className="side-head">Library</p>
        <nav className="side-nav">
          <Link href="/library" className={'side-link' + (on('/library') ? ' on' : '')}><Icon name="heart" />Saved songs</Link>
          <Link href="/library#recent" className="side-link"><Icon name="clock" />Recently played</Link>
        </nav>
        <p className="side-head">Account</p>
        <nav className="side-nav">
          {account ? (
            <Link href={account[1]} className={'side-link' + (on(account[1]) ? ' on' : '')}><Icon name={account[2]} />{account[0]}{unread > 0 ? <span className="badge">{unread}</span> : null}</Link>
          ) : (
            <>
              <Link href="/login" className={'side-link' + (on('/login') ? ' on' : '')}><Icon name="login" />Sign in</Link>
              <Link href="/register" className={'side-link' + (on('/register') ? ' on' : '')}><Icon name="user" />Register as an artist</Link>
            </>
          )}
          <Link href="/p/about" className={'side-link' + (on('/p/about') ? ' on' : '')}><Icon name="info" />About LWEL</Link>
          {user && <button className="side-link" onClick={signOut}><Icon name="logout" />Sign out</button>}
        </nav>
      </aside>

      <div className="mobilebar">
        <div className="mb-top">
          <Link href="/" className="brand"><img className="mini" src="/logo.jpg" alt="" />LW<b>E</b>L Music</Link>
          <div className="mb-acct">
            <Link href="/discover" className="icon-btn" aria-label="Search"><Icon name="search" /></Link>
            {account ? (
              <AccountMenu user={user} me={me} unread={unread} />
            ) : (
              <>
                <Link className="small-link" href="/login">Sign in</Link>
                <Link className="btn small-btn" href="/register">Register</Link>
              </>
            )}
          </div>
        </div>
        <nav className="mb-tabs" aria-label="Main">
          {MAIN.map(([label, href, icon]) => (
            <Link key={href} href={href} className={'tab-link' + (on(href) ? ' on' : '')} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></Link>
          ))}
        </nav>
      </div>
    </>
  )
}
