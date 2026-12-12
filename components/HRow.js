'use client'
import { useRef } from 'react'

// A horizontal row of cards with scroll arrows on computers (phones just swipe).
export default function HRow({ children, label }) {
  const ref = useRef(null)
  const by = (d) => { const el = ref.current; if (el) el.scrollBy({ left: d * el.clientWidth * 0.85, behavior: 'smooth' }) }
  return (
    <div className="hrow-wrap">
      <div className="hrow" ref={ref} aria-label={label}>{children}</div>
      <button className="hrow-btn left" onClick={() => by(-1)} aria-label="Scroll left">‹</button>
      <button className="hrow-btn right" onClick={() => by(1)} aria-label="Scroll right">›</button>
    </div>
  )
}
