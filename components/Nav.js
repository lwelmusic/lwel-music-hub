'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { supabase } from '../lib/supabase'

const ICONS = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  discover: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M15.5 8.5l-2 5-5 2 2-5z'],
  users: ['M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2', 'M10 11a4 4 0 100-8 4 4 0 000 8z', 'M21 21v-2a4 4 0 00-3-3.9', 'M16 3.1a4 4 0 010 7.8'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
  heart: ['M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 000-7.8z'],
  user: ['M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2', 'M12 11a4 4 0 100-8 4 4 0 000 8z'],
  shield: ['M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z'],
  login: ['M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4', 'M10 17l5-5-5-5', 'M15 12H3'],
  info: ['M12 21a9 9 0 100-18 9 9 0 000 18z', 'M12 16v-4', 'M12 8h.01']
}
function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d, i) => <path key={i} d={d} />)}
    </svg>
  )
}

const MAIN = [['Home', '/', 'home'], ['Discover', '/discover', 'discover'], ['Artists', '/artists', 'users'], ['Playlists', '/playlists', 'list'], ['Library', '/library', 'heart']]

export default function Nav() {
  const path = usePathname() || '/'
  const [user, setUser] = useState(null)
  const [admin, setAdmin] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!user) { setAdmin(false); setUnread(0); return }
    let t
    supabase.from('profiles').select('role').eq('id', user.id).maybeSingle().then(({ data }) => {
      const isAdmin = data?.role === 'admin'
      setAdmin(isAdmin)
      if (isAdmin) return
      const count = () => supabase.from('messages').select('id', { count: 'exact', head: true }).is('read_at', null).then(({ count: c }) => setUnread(c || 0))
      count()
      t = setInterval(() => { if (!document.hidden) count() }, 60000)
    })
    return () => clearInterval(t)
  }, [user])

  const on = (href) => (href === '/' ? path === '/' : path === href || path.startsWith(href + '/'))
  const account = user ? (admin ? ['Administrator', '/admin', 'shield'] : ['My dashboard', '/dashboard', 'user']) : null

  return (
    <>
      <aside className="sidebar" aria-label="Main">
        <Link href="/" className="brand side-brand"><img className="mini" src="/logo.jpg" alt="" />LW<b>E</b>L Music</Link>
        <nav className="side-nav">
          {MAIN.map(([label, href, icon]) => (
            <Link key={href} href={href} className={'side-link' + (on(href) ? ' on' : '')} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} />{label}</Link>
          ))}
        </nav>
        <div className="side-sep" />
        <nav className="side-nav">
          {account ? (
            <Link href={account[1]} className={'side-link' + (on(account[1]) ? ' on' : '')}><Icon name={account[2]} />{account[0]}{unread > 0 ? <span className="badge">{unread}</span> : null}</Link>
          ) : (
            <>
              <Link href="/login" className={'side-link' + (on('/login') ? ' on' : '')}><Icon name="login" />Sign in</Link>
              <Link href="/register" className={'side-link' + (on('/register') ? ' on' : '')}><Icon name="user" />Register as an artist</Link>
            </>
          )}
          <Link href="/p/about" className={'side-link' + (on('/p/about') ? ' on' : '')}><Icon name="info" />About</Link>
        </nav>
      </aside>

      <div className="mobilebar">
        <div className="mb-top">
          <Link href="/" className="brand"><img className="mini" src="/logo.jpg" alt="" />LW<b>E</b>L Music</Link>
          <div className="mb-acct">
            {account ? (
              <Link className="btn ghost small-btn" href={account[1]}>{account[0]}{unread > 0 ? <span className="badge">{unread}</span> : null}</Link>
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
