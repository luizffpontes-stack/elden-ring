// Guarda a página para abrir sem internet. Não toca nas marcações (elas ficam no localStorage).
// versão __VERSAO__
const CACHE = 'mapa-elden-ring';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.add(new Request('./', { cache: 'reload' }))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;
  // só a página do app: outro arquivo aberto na mesma pasta não pode tomar o lugar da cópia
  const raiz = new URL('./', self.registration.scope).pathname, onde = new URL(e.request.url).pathname;
  if (onde !== raiz && onde !== raiz + 'index.html') return;
  const rede = fetch(e.request, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put('./', r.clone());
    return r;
  });
  // Rede primeiro, para pegar versão nova; se demorar 3 s ou falhar, abre a cópia guardada.
  e.waitUntil(rede.catch(() => {}));
  e.respondWith((async () => {
    const guardada = await (await caches.open(CACHE)).match('./');
    if (!guardada) return rede;
    const limite = new Promise(ok => setTimeout(() => ok(guardada), 3000));
    return Promise.race([rede.then(r => r.ok ? r : guardada, () => guardada), limite]);
  })());
});
