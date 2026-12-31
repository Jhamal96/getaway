// Written by release/stamp.mjs. Keeps one full release of the site on the device and swaps to the next one only when all of it has arrived.
const VERSION = '__VERSION__', FILES = __FILES__, STORE = 'getaway-files', EXTRA = 'getaway-extra';
const scope = new URL(self.registration.scope);
const key = path => new URL(path + '?h=' + FILES[path], scope).href;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

async function bring(path) {
  const r = await fetch(key(path), { cache: 'no-store' });
  if (!r.ok || r.redirected) throw Error(path + ' did not load');
  const body = await r.clone().arrayBuffer();
  // The host may add its own script to a page, so index.html is checked by its release number, the rest by content.
  const good = path === './' ? new TextDecoder().decode(body).includes(`content="${VERSION}"`)
    : hex(await crypto.subtle.digest('SHA-256', body)).startsWith(FILES[path]);
  if (!good) throw Error(path + ' is from another release');
  return r;
}

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(STORE);
  // Photos are kept when first seen. Files that did not change since the last release are not downloaded again.
  await Promise.all(Object.keys(FILES).filter(p => !p.startsWith('img/')).map(async p => {
    if (!await c.match(key(p))) await c.put(key(p), await bring(p));
  }));
  if (!self.registration.active) await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(STORE), keep = new Set(Object.keys(FILES).map(key));
  await Promise.all((await c.keys()).filter(r => !keep.has(r.url)).map(r => c.delete(r)));
  await self.clients.claim();
})()));

self.addEventListener('message', e => { if (e.data === 'switch') self.skipWaiting(); });

const mine = u => {
  if (u.origin !== scope.origin || !u.pathname.startsWith(scope.pathname)) return null;
  const p = u.pathname.slice(scope.pathname.length) || './';
  return Object.hasOwn(FILES, p) ? p : null;
};
// Fonts and the pinned sign-in library never change at their address.
const fixed = u => /^(fonts\.gstatic\.com|fonts\.googleapis\.com|esm\.sh)$/.test(u.hostname);

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), p = r.method === 'GET' && mine(u);
  if (p) e.respondWith((async () => {
    const c = await caches.open(STORE), had = await c.match(key(p));
    if (had) return had;
    try { const got = await bring(p); await c.put(key(p), got.clone()); return got; } catch { return fetch(r); }
  })());
  else if (r.method === 'GET' && fixed(u)) e.respondWith((async () => {
    const c = await caches.open(EXTRA), had = await c.match(r);
    if (had) return had;
    const got = await fetch(r); if (got.ok) c.put(r, got.clone()); return got;
  })());
});
