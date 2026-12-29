// Conserva tutti i file dell'app, così si apre anche senza rete. I dati non passano mai da qui: stanno in IndexedDB.
// Versione ed elenco dei file vengono inseriti durante la build.
const VERSION = '__VERSION__'
const FILES = ['__FILES__']

const { scope } = self.registration
const { pathname: base } = new URL(scope)
// Più app possono condividere lo stesso dominio, come su GitHub Pages
const PREFIX = `app:${base}:`
const CACHE = PREFIX + VERSION

self.addEventListener('install', (event) => {
  // O si salva tutto o la versione nuova non viene installata: mai file di versioni diverse
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(['', ...FILES].map(file => new Request(scope + file, { cache: file.startsWith('_nuxt/') ? 'default' : 'reload' })))
  ))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(names =>
    Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)))
  ))
})

// La versione nuova aspetta: la attiva l'utente, oppure la chiusura dell'app
self.addEventListener('message', ({ data }) => {
  if (data === 'activate')
    self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(base))
    return

  // API e amministrazione hanno senso solo con il server raggiungibile
  if (/^(api|server)(\/|$)/.test(url.pathname.slice(base.length)))
    return

  event.respondWith(respond(request))
})

async function respond(request) {
  const cache = await caches.open(CACHE)
  // Ogni pagina parte dallo stesso HTML
  const cached = await cache.match(request.mode === 'navigate' ? scope : request, { ignoreVary: true })
  return cached ?? fetch(request)
}
