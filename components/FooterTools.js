'use client'
import { useEffect, useState } from 'react'
import { usePlayer } from './PlayerProvider'
import { SITE_URL } from '../lib/site'

export default function FooterTools() {
  const { dataSaver, setDataSaver } = usePlayer()
  const [prompt, setPrompt] = useState(null)
  const [ios, setIos] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      const had = !!navigator.serviceWorker.controller
      navigator.serviceWorker.register('/sw.js').then((reg) => reg.update()).catch(() => {})
      let reloaded = false
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // a newer version of the app has taken over: refresh once, unless music is playing
        const a = document.querySelector('audio')
        if (!had || reloaded || (a && !a.paused)) return
        reloaded = true
        window.location.reload()
      })
    }
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone
    setInstalled(!!standalone)
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !standalone)
    const on = (e) => { e.preventDefault(); setPrompt(e) }
    window.addEventListener('beforeinstallprompt', on)
    window.addEventListener('appinstalled', () => setInstalled(true))
    return () => window.removeEventListener('beforeinstallprompt', on)
  }, [])

  async function install() {
    prompt.prompt()
    await prompt.userChoice
    setPrompt(null)
  }

  return (
    <div className="ftools">
      <label className="switch">
        <input type="checkbox" checked={dataSaver} onChange={(e) => setDataSaver(e.target.checked)} />
        <span>Data saver (does not load pictures)</span>
      </label>
      <button className="btn ghost" onClick={() => window.open('https://wa.me/?text=' + encodeURIComponent('LWEL Music Hub: SDA music from choirs and artists. Listen, download and share for free: ' + SITE_URL + '\n\nIf it does not open on your phone, go to Settings, Network, Private DNS, choose the hostname option, type dns.google and save. Then open the link again.'))}>Share this app on WhatsApp</button>
      {!installed && prompt && <button className="btn ghost" onClick={install}>Install the app</button>}
      {!installed && ios && <span className="muted small">To install on iPhone: tap Share, then Add to Home Screen.</span>}
    </div>
  )
}
