/** Pictures get small before they are kept: a phone takes 5 MB, a cloth needs 200 KB. */
export async function shrink(file: Blob, most = 1400): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url })
    const by = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * by); c.height = Math.round(img.naturalHeight * by)
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.78))
  } finally { URL.revokeObjectURL(url) }
}
export const VOICE_SECONDS = 60
/** Records until stop() or a minute has passed. */
export async function record(onSecond: (s: number) => void): Promise<{ stop: () => void; done: Promise<{ blob: Blob; secs: number }> }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported(m))
  const tape = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 }), parts: Blob[] = []
  let secs = 0
  const stop = () => { if (tape.state !== 'inactive') tape.stop() }
  const clock = setInterval(() => { onSecond(++secs); if (secs >= VOICE_SECONDS) stop() }, 1000)
  tape.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
  const done = new Promise<{ blob: Blob; secs: number }>((ok) => { tape.onstop = () => { clearInterval(clock); stream.getTracks().forEach((t) => t.stop()); ok({ blob: new Blob(parts, { type: tape.mimeType }), secs: Math.max(1, secs) }) } })
  tape.start()
  return { stop, done }
}
