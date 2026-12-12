'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '../lib/supabase'
import Avatar from './Avatar'

const TYPES = { solo: 'Solo artist', choir: 'Choir', group: 'Singing group' }

// The profile icon: shows who is signed in, offers the main account actions, and signs out.
export default function AccountMenu({ user, me, unread }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const path = usePathname()
  const router = useRouter()

  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (!open) return
    const down = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    const key = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', down)
    document.addEventListener('touchstart', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('touchstart', down); document.removeEventListener('keydown', key) }
  }, [open])

  const admin = me?.role === 'admin'
  const name = me?.display_name || 'My account'
  async function signOut() { setOpen(false); await supabase.auth.signOut(); router.push('/') }

  return (
    <div className="acct-menu" ref={ref}>
      <button className="tb-avatar" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu">
        {me?.avatar_url ? <img src={me.avatar_url} alt="" /> : <span>{name.charAt(0)}</span>}
        {unread > 0 ? <span className="dotbadge">{unread}</span> : null}
      </button>
      {open && (
        <div className="acct-pop" role="menu">
          <div className="acct-head">
            <Avatar profile={{ display_name: name, avatar_url: me?.avatar_url }} size={48} />
            <div className="acct-id">
              <b>{name}</b>
              <small>{admin ? 'Administrator' : TYPES[me?.profile_type] || 'Artist account'}</small>
              <small className="muted">{user.email}</small>
            </div>
          </div>
          <div className="acct-sep" />
          {admin ? (
            <Link role="menuitem" className="acct-link" href="/admin">Administrator area</Link>
          ) : (
            <>
              <Link role="menuitem" className="acct-link" href={`/artist/${user.id}`}>View my public profile</Link>
              <Link role="menuitem" className="acct-link" href="/dashboard">My dashboard</Link>
              <Link role="menuitem" className="acct-link" href="/dashboard#edit">Edit profile</Link>
              <Link role="menuitem" className="acct-link" href="/upload">Upload a song</Link>
              <Link role="menuitem" className="acct-link" href="/dashboard#messages">Messages{unread > 0 ? <span className="badge">{unread}</span> : null}</Link>
              <Link role="menuitem" className="acct-link" href="/dashboard#account">Account and password</Link>
            </>
          )}
          <div className="acct-sep" />
          <button role="menuitem" className="acct-link acct-out" onClick={signOut}>Sign out</button>
        </div>
      )}
    </div>
  )
}
