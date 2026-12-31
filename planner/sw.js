// Written by release/stamp.mjs. Keeps one full release of the site on the device and swaps to the next one only when all of it has arrived.
const VERSION = '492a89c3d9104375', FILES = {
 "./": "8b6d4b157dcee8fe",
 "app.css": "1090354bb4753398",
 "app.js": "5ccb5951175c62bd",
 "calc.js": "56784795c9b6dea8",
 "data.js": "ca3e595d0aa4440d",
 "icons.js": "7855945679740e47",
 "icons/icon-180.png": "d14fcc25f390889c",
 "icons/icon-192.png": "b57413ab6ae593c8",
 "icons/icon-512.png": "acec80899275629c",
 "icons/icon-mask-512.png": "2467c0af5009ea6e",
 "icons/icon.svg": "26e80ecd8ae0f96b",
 "img/airbnb.jpg": "48794eeb420515aa",
 "img/beach.jpg": "ddbc73cd48a429f6",
 "img/cabin.jpg": "7cd973c7e4c98b34",
 "img/car.jpg": "20d4b64b705cd409",
 "img/coast.jpg": "de7a6033db426d96",
 "img/lagoon.jpg": "40c3abeecef0db13",
 "img/lake.jpg": "1c87cd3b0057dd64",
 "img/map.jpg": "5c1e00d82a345554",
 "img/miami.jpg": "40ec7522e77c53ac",
 "img/nassau.jpg": "730373b9a1002d36",
 "img/palm.jpg": "3ca5df833bb86370",
 "img/reef.jpg": "5a28dd98975aab99",
 "img/resort.jpg": "6c5e4c4c1ff9e63f",
 "img/river.jpg": "4d970fa00ef79c31",
 "img/sea.jpg": "e0b44fe0b7dd85eb",
 "img/ship.jpg": "25073e449537af1a",
 "img/wing.jpg": "2a7ce62d9fefb301",
 "links.js": "a2e5d2aa2f3335f9",
 "manifest.webmanifest": "72f24e2d65a7eab9",
 "map.js": "052c67af26c615d0",
 "pins.js": "4194def1fc59985f",
 "shell.css": "979929bbf91f419f",
 "shell.js": "1660794a96294b7b",
 "site.js": "de2eed5bff800bdf",
 "store.js": "a375b5765860b23a"
}, STORE = 'getaway-files', EXTRA = 'getaway-extra';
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
