import { supabase } from './supabase'
import { toSquareJpeg } from './media'
import { storage } from './storage'

// Checks a chosen picture and returns a 400 x 400 JPEG ready to save.
export async function prepareAvatar(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Please choose a picture (a JPG or PNG photo).')
  if (file.size > 10 * 1024 * 1024) throw new Error('That picture is too large. Please choose one under 10 MB.')
  let bmp
  try { bmp = await createImageBitmap(file) } catch (e) { throw new Error('That picture could not be read. Please choose another one.') }
  const small = Math.min(bmp.width, bmp.height) < 200
  if (bmp.close) bmp.close()
  if (small) throw new Error('That picture is too small. Please choose one that is at least 200 pixels wide.')
  return toSquareJpeg(file, 400)
}

export async function saveAvatar(uid, blob) {
  const path = `${uid}/avatar.jpg`
  const up = await storage.from('avatars').upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
  if (up.error) throw up.error
  const url = storage.from('avatars').getPublicUrl(path).data.publicUrl + '?v=' + Date.now()
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', uid)
  if (error) throw error
  return url
}

export const blobToDataUrl = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob) })
export const dataUrlToBlob = async (d) => (await fetch(d)).blob()
export const PENDING_KEY = 'lwel_pending_avatar'
