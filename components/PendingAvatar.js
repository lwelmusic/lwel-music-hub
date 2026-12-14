'use client'
import { useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { saveAvatar, dataUrlToBlob, PENDING_KEY } from '../lib/avatar'

// When someone registers, they cannot save a picture until they have confirmed their email and signed in.
// Their chosen picture waits on their device and is saved automatically at their first sign-in.
export default function PendingAvatar() {
  useEffect(() => {
    const run = async (user) => {
      if (!user) return
      let pend = null
      try { pend = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null') } catch (e) {}
      if (!pend || pend.email !== (user.email || '').toLowerCase()) return
      try {
        const { data: p } = await supabase.from('profiles').select('avatar_url').eq('id', user.id).maybeSingle()
        if (p && !p.avatar_url) await saveAvatar(user.id, await dataUrlToBlob(pend.data))
        localStorage.removeItem(PENDING_KEY)
        window.dispatchEvent(new Event('lwel-profile-updated'))
      } catch (e) { /* try again on the next sign-in */ }
    }
    supabase.auth.getSession().then(({ data }) => run(data.session?.user))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => run(s?.user))
    return () => data.subscription.unsubscribe()
  }, [])
  return null
}
