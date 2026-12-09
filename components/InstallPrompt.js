'use client'
import { useEffect, useState } from 'react'

const KEY = 'lwel_install_dismissed'

// A friendly, dismissible invitation to install the app. It appears once a visitor has spent a little
// time on the site, and stays away for two weeks if they dismiss it or once the app is installed.
export default function InstallPrompt() {
  const [ev, setEv] = useState(null)
  const [ios, setIos] = useState(false)
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState(true)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
    if (standalone) return
    let dismissed = 0
    try { dismissed = Number(localStorage.getItem(KEY) || 0) } catch (e) {}
    if (Date.now() - dismissed < 14 * 864e5) return
    setHidden(false)
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent))
    const onPrompt = (e) => { e.preventDefault(); setEv(e) }
    const onInstalled = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    const timer = setTimeout(() => setReady(true), 20000)
    return () => { clearTimeout(timer); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  function dismiss() {
    try { localStorage.setItem(KEY, String(Date.now())) } catch (e) {}
    setHidden(true)
  }
  async function install() {
    if (!ev) return
    ev.prompt()
    const { outcome } = await ev.userChoice
    setEv(null)
    if (outcome === 'accepted') setHidden(true); else dismiss()
  }

  if (hidden || !ready || (!ev && !ios)) return null
  return (
    <div className="installbar" role="region" aria-label="Install the app">
      <img src="/icon-192.png" alt="" width="44" height="44" />
      <div className="itext">
        <b>Install LWEL Music Hub</b>
        <span>{ev ? 'Open it from your home screen, listen faster and keep music playing in the background.' : 'Tap the Share button, then choose Add to Home Screen.'}</span>
      </div>
      {ev && <button className="btn" onClick={install}>Install</button>}
      <button className="pclose" onClick={dismiss} aria-label="Not now">✕</button>
    </div>
  )
}
