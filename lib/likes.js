'use client'
import { useCallback, useEffect, useState } from 'react'

const LIKES = 'lwel_likes'
const RECENT = 'lwel_recent'
const read = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : [] } catch (e) { return [] } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) {} }

export const getRecent = () => read(RECENT)
export function addRecent(id) {
  const r = read(RECENT).filter((x) => x !== id)
  r.unshift(id)
  write(RECENT, r.slice(0, 30))
}

// Songs a listener has saved. They live on the listener's own device, so no account is needed.
export function useLikes() {
  const [likes, setLikes] = useState([])
  useEffect(() => {
    const sync = () => setLikes(read(LIKES))
    sync()
    window.addEventListener('lwel-likes', sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener('lwel-likes', sync); window.removeEventListener('storage', sync) }
  }, [])
  const toggle = useCallback((id) => {
    const l = read(LIKES), i = l.indexOf(id)
    if (i >= 0) l.splice(i, 1); else l.unshift(id)
    write(LIKES, l.slice(0, 300))
    window.dispatchEvent(new Event('lwel-likes'))
  }, [])
  return { likes, has: (id) => likes.includes(id), toggle }
}
