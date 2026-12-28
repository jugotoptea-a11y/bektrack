/* BecaTrack Service Worker (PWA instalable, sin caché de datos privados)
 * Regla de seguridad SDD §10.4:
 *   - Estrictamente network-only para /api/*, /dashboard/* (HTML/RSC) y URLs externas/R2.
 *   - Nunca intercepta navegaciones cross-origin para preservar Content-Disposition/redirecciones.
 *   - Nunca almacena PII ni respuestas autenticadas en dispositivos compartidos.
 *   - Solo precarga /offline, los 3 íconos PWA y /logo-opcion-atlantico.png.
 */

const CACHE_NAME = 'becatrack-shell-v1';
const PUBLIC_ASSETS = [
  '/offline',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/logo-opcion-atlantico.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PUBLIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function esRutaSensible(url) {
  return (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/dashboard' ||
    url.pathname.startsWith('/dashboard/') ||
    url.searchParams.has('_rsc')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Nunca interceptar peticiones/navegaciones cross-origin (incl. URLs prefirmadas de R2).
  if (url.origin !== self.location.origin) return;

  // Navegación HTML hacia rutas protegidas o sensibles: siempre red, fallback solo a /offline.
  if (esRutaSensible(url)) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(async () => {
          const offline = await caches.match('/offline');
          return (
            offline ||
            new Response('Sin conexión a internet.', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        }),
      );
    }
    return;
  }

  // Solo recursos públicos precargados se pueden responder desde caché.
  if (PUBLIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(url.pathname).then((cached) => cached || fetch(request)),
    );
    return;
  }

  // Resto de navegaciones públicas: red con fallback a /offline si no hay internet.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const offline = await caches.match('/offline');
        return (
          offline ||
          new Response('Sin conexión a internet.', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
      }),
    );
  }
});
