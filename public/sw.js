// Lets the browser version open without internet. The records themselves are kept by the app (IndexedDB), never here.
const KEEP = 'dorji-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('dorji-') && k !== KEEP).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
// The page tells what it needed to start, so the very first visit already counts.
self.addEventListener('message', (e) => { if (Array.isArray(e.data?.keep)) e.waitUntil(caches.open(KEEP).then((c) => Promise.all(e.data.keep.map((u) => c.add(u).catch(() => {}))))) })
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), home = new URL('./', self.location).href
  if (e.request.method !== 'GET' || !url.href.startsWith(home)) return
  const path = url.href.slice(home.length)
  if (e.request.mode === 'navigate') {
    if (/^(login|sso|t\/|s\/)/.test(path)) return
    e.respondWith(fetch(e.request).then((a) => { if (a.ok && !a.redirected) { const copy = a.clone(); e.waitUntil(caches.open(KEEP).then((c) => c.put(home, copy))) } return a }).catch(() => caches.match(home).then((a) => a ?? Response.error())))
  } else if (/^(build|brand-fonts|brand|mark)\//.test(path)) {
    e.respondWith(caches.match(e.request).then((a) => a ?? fetch(e.request).then((b) => { if (b.ok) { const copy = b.clone(); e.waitUntil(caches.open(KEEP).then((c) => c.put(e.request, copy))) } return b })))
  }
})
