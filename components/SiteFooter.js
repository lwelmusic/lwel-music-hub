'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '../lib/supabase'
import { DEFAULTS } from '../lib/defaults'
import FooterTools from './FooterTools'

const LINKS = [['About', '/p/about'], ['Terms of use', '/p/terms'], ['Privacy notice', '/p/privacy'], ['Copyright and takedown', '/p/copyright'], ['Contributor agreement', '/p/contributor-agreement'], ['Contact', '/p/contact'], ['Having trouble?', '/check']]

export default function SiteFooter() {
  const [t, setT] = useState({})
  useEffect(() => {
    supabase.from('site_content').select('key,value').in('key', ['footer_text', 'footer_contact'])
      .then(({ data }) => { const m = {}; (data || []).forEach((r) => { m[r.key] = r.value }); setT(m) })
  }, [])
  const text = t.footer_text !== undefined ? t.footer_text : DEFAULTS.footer_text
  const contact = t.footer_contact !== undefined ? t.footer_contact : DEFAULTS.footer_contact
  return (
    <footer className="sitefooter">
      <div className="fcols">
        <div className="fbrand">
          <Link href="/" className="brand"><img className="mini" src="/logo.jpg" alt="" />LW<b>E</b>L Music</Link>
          {text && <p>{text}</p>}
          {contact && <p className="muted small">{contact}</p>}
        </div>
        <nav aria-label="Footer" className="flinks2">
          {LINKS.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
        </nav>
      </div>
      <FooterTools />
      <p className="muted small fcopy">© {new Date().getFullYear()} LWEL Music Hub. Every song belongs to its artist.</p>
    </footer>
  )
}
