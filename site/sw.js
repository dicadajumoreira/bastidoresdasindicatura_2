// Service Worker · Bastidores da Sindicatura
// Estrategia simples e segura:
//   - Nunca cachea paginas HTML (sempre rede): se der update, o membro
//     ve a nova versao na mesma hora.
//   - Nunca cachea /.netlify/functions/* nem /api/* (dados sensiveis).
//   - Cachea assets estaticos do mesmo dominio (JS, CSS, imagens,
//     fontes) com stale-while-revalidate: entrega do cache rapido e
//     atualiza em background.
//   - Offline fallback: se o navegador estiver offline e pedir uma HTML,
//     entrega a Area de Membros do cache (ou uma pagina minima).

const CACHE_NAME = 'bastidores-v1';
const OFFLINE_URL = '/offline.html';
const PRECACHE = [
  OFFLINE_URL,
  '/favicon-32.png',
  '/favicon-512.png',
  '/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar chamadas ao backend
  if (url.pathname.startsWith('/.netlify/') || url.pathname.startsWith('/api/')) return;
  // Nunca cachear PDFs (podem ser grandes e a Juliana atualiza)
  if (url.pathname.startsWith('/vault/') || url.pathname.endsWith('.pdf')) return;

  const accept = req.headers.get('accept') || '';
  const isHTML = req.mode === 'navigate' || accept.includes('text/html');

  if (isHTML) {
    // Network-first pra HTML; offline cai no fallback
    event.respondWith((async () => {
      try {
        return await fetch(req);
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(OFFLINE_URL)) || new Response('Offline', {status: 503});
      }
    })());
    return;
  }

  // Assets: stale-while-revalidate
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req);
    const network = fetch(req).then((res) => {
      if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    return cached || network || new Response('', {status: 504});
  })());
});
