// Shared helpers for pictures and audio files
export async function toSquareJpeg(file, size = 600) {
  const bmp = await createImageBitmap(file)
  const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = size
  c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}

export function checkAudio(file) {
  return new Promise((resolve, reject) => {
    const a = new Audio()
    const url = URL.createObjectURL(file)
    const fail = (m) => { clearTimeout(t); URL.revokeObjectURL(url); reject(new Error(m)) }
    const t = setTimeout(() => fail('This file could not be read as audio.'), 10000)
    a.onloadedmetadata = () => {
      clearTimeout(t); URL.revokeObjectURL(url)
      if (isFinite(a.duration) && a.duration >= 10) resolve()
      else reject(new Error('The audio is too short or damaged.'))
    }
    a.onerror = () => fail('This file could not be read as audio.')
    a.src = url
  })
}
