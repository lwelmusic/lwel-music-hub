'use client'
import { useLikes } from '../lib/likes'

export default function HeartButton({ id, label, inline }) {
  const { has, toggle } = useLikes()
  const on = has(id)
  const click = (e) => { e.preventDefault(); e.stopPropagation(); toggle(id) }
  return (
    <button className={label ? 'btn ghost' : inline ? 'heart-inline' : 'heart'} onClick={click} aria-pressed={on}
      aria-label={on ? 'Remove from your library' : 'Save to your library'}>
      {label ? (on ? '♥ Saved' : '♡ Save') : (on ? '♥' : '♡')}
    </button>
  )
}
