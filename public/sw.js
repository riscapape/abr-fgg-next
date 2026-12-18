// ABR-FGG — Service Worker
// Responsabilidades:
//  1. Offline: cache das páginas visitadas (network-first + fallback do cache)
//     e dos assets estáticos (cache-first / stale-while-revalidate).
//  2. Push: exibe notificações enviadas pelo servidor (avisos de qualificação).
//
// Atualizações são controladas: um novo SW só assume após o cliente receber
// a mensagem SKIP_WAITING (o card de "nova versão" no app dispara isso).

const VERSION = 'v1'
const STATIC_CACHE = `abr-fgg-static-${VERSION}`
const PAGE_CACHE = `abr-fgg-pages-${VERSION}`

const PRECACHE_URLS = [
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
]

// URLs que nunca são capturadas (dados por usuário/sessão ou APIs dinâmicas).
const EXCLUDED_PATH_PREFIXES = [
  '/api/',
  '/login',
  '/forgot-password',
  '/update-password'
]

function isExcluded(pathname) {
  return EXCLUDED_PATH_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

// Chave de cache estável: o token `_rsc` muda a cada deploy e quebraria o
// cache entre versões — normalizamos o valor, mantendo pathname e demais
// parâmetros de query.
function cacheKeyFor(url) {
  const key = new URL(url)
  if (key.searchParams.has('_rsc')) key.searchParams.set('_rsc', 'sw')
  return key.toString()
}

async function cachePut(cacheName, request, response) {
  if (!response || !response.ok || response.status !== 200) return
  if (response.type !== 'basic') return
  try {
    const cache = await caches.open(cacheName)
    await cache.put(request, response.clone())
  } catch {
    // Cache API pode falhar (quota/modo privado) — nunca quebra a resposta.
  }
}

async function cacheMatchKey(cacheName, key) {
  try {
    const cache = await caches.open(cacheName)
    return (await cache.match(key)) ?? null
  } catch {
    return null
  }
}

const OFFLINE_HTML = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>ABR-FGG — Offline</title>
<style>
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         background: #171717; color: #fafafa; font-family: ui-sans-serif, system-ui, sans-serif; }
  .card { text-align: center; padding: 2rem; }
  h1 { font-size: 1.25rem; margin: 0 0 .5rem; }
  p { color: #a3a3a3; margin: 0; font-size: .875rem; }
</style>
</head>
<body>
  <div class="card">
    <h1>Você está offline</h1>
    <p>Abra uma página já visitada ou reconecte para carregar dados atualizados.</p>
  </div>
</body>
</html>`

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then(cache => cache.addAll(PRECACHE_URLS))
      .catch(() => {
        // Pre-cache é melhor-esforço: não bloqueia a instalação do SW.
      })
    // Sem skipWaiting: a atualização só ocorre com SKIP_WAITING do cliente.
  )
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key => key !== STATIC_CACHE && key !== PAGE_CACHE)
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET') return

  let url
  try {
    url = new URL(request.url)
  } catch {
    return
  }
  if (url.origin !== self.location.origin) return
  if (isExcluded(url.pathname)) return

  // 1) Assets estáticos do build: cache-first (imutáveis por deploy).
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      caches.match(request).then(
        cached =>
          cached ??
          fetch(request).then(response => {
            cachePut(STATIC_CACHE, request, response)
            return response
          })
      )
    )
    return
  }

  // 2) Imagens/fontes/ícones: stale-while-revalidate.
  if (/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(cached => {
        const network = fetch(request)
          .then(response => {
            cachePut(STATIC_CACHE, request, response)
            return response
          })
          .catch(() => null)
        return cached ?? network
      })
    )
    return
  }

  // 3) Navegações (HTML) e payloads RSC: network-first com fallback do cache.
  //    Offline: mostra a última versão capturada; sem cache, página offline.
  const isNavigation = request.mode === 'navigate'
  const isRsc = request.headers.get('RSC') === '1' || url.searchParams.has('_rsc')
  if (!isNavigation && !isRsc) return

  const key = cacheKeyFor(url)
  event.respondWith(
    fetch(request)
      .then(response => {
        cachePut(PAGE_CACHE, key, response)
        return response
      })
      .catch(async () => {
        const cached = await cacheMatchKey(PAGE_CACHE, key)
        if (cached) return cached
        if (isNavigation) {
          return new Response(OFFLINE_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          })
        }
        // RSC sem cache: devolve erro para o framework tratar (useOffline
        // mantém a requisição pendente e repete quando a conexão voltar).
        return new Response('Offline', { status: 503, statusText: 'Offline' })
      })
  )
})

// ===== Push =====

self.addEventListener('push', event => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = {}
  }

  const title = data.title || 'ABR-FGG'
  const options = {
    body: data.body || '',
    icon: data.icon || '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: data.url || '/dashboard' }
  }
  if (data.tag) options.tag = data.tag

  event.waitUntil(self.registration.showNotification(title, options))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/dashboard'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(clientList => {
        for (const client of clientList) {
          if (client.url.startsWith(self.location.origin)) {
            client.focus()
            if (typeof client.navigate === 'function') client.navigate(url)
            return undefined
          }
        }
        return self.clients.openWindow(url)
      })
  )
})

// ===== Mensagens do cliente =====

self.addEventListener('message', event => {
  const data = event.data
  if (!data || typeof data !== 'object') return

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting()
    return
  }

  if (data.type === 'CLEAR_CACHES') {
    // Usado no logout: remove páginas em cache (dados por usuário).
    event.waitUntil(
      caches
        .keys()
        .then(keys => Promise.all(keys.map(key => caches.delete(key))))
        .then(() => {
          if (event.ports && event.ports[0]) event.ports[0].postMessage({ ok: true })
        })
    )
  }
})