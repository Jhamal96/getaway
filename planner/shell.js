// Installed app behavior: over-the-air updates, the Android back button and touch feedback. The artifact does not load this file.
(() => {
const app = window.GetawayApp, $ = s => document.querySelector(s);
let bar;
function offer(text, label, act) {
  bar?.remove(); bar = document.createElement('div'); bar.className = 'updateBar'; bar.setAttribute('role', 'status');
  const say = document.createElement('span'), go = document.createElement('button'), no = document.createElement('button');
  say.textContent = text; go.textContent = label; go.className = 'yesBtn'; no.textContent = 'Later'; go.type = no.type = 'button';
  go.onclick = () => { go.disabled = true; act(); }; no.onclick = () => { bar.remove(); bar = null; };
  bar.append(say, no, go); document.body.append(bar);
}

// Updates download in the background. They switch at once if nothing has been touched yet, otherwise when the person says so.
let touched = false, asked = false;
for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => touched = true, { once: true, capture: true });
if ('serviceWorker' in navigator) {
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && asked) location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    const swap = () => { asked = true; reg.waiting?.postMessage('switch'); };
    const ready = () => { if (!reg.waiting || !had) return; touched ? offer('A new version is ready', 'Update', swap) : swap(); };
    const follow = w => w?.addEventListener('statechange', () => { if (w.state === 'installed') ready(); });
    ready(); follow(reg.installing); reg.addEventListener('updatefound', () => follow(reg.installing));
    let last = Date.now();
    const look = () => { if (Date.now() - last > 60000) { last = Date.now(); reg.update().catch(() => {}); } };
    document.addEventListener('visibilitychange', () => document.hidden || look());
    addEventListener('online', look); setInterval(look, 30 * 60000);
  }).catch(() => {});
}

if (!app) return;
document.documentElement.classList.add('inApp');
// Only a change to the Android part itself needs a new file from the download page.
fetch('release.json', { cache: 'no-store' }).then(r => r.json()).then(r => {
  if (r.android > app.version()) offer('A new Getaway app is ready to download', 'Get it', () => { open('download/', '_blank'); bar?.remove(); });
}).catch(() => {});

window.getawayBack = () => {
  const pics = $('dialog[open]'); if (pics) { pics.close(); return true; }
  if ($('#app.open')) { $('#scrim').click(); return true; }
  if ($('#gate') && !$('#gate').hidden) return false; // sign-in covers the tabs
  const tabs = [...document.querySelectorAll('#nav .tabs button')], shown = $('#main') && !$('#main').inert;
  if (shown && tabs[0] && tabs[0].getAttribute('aria-current') !== 'page') { tabs[0].click(); return true; }
  return false;
};
document.addEventListener('click', e => { if (e.isTrusted && e.target.closest('#nav button,[role=switch],input[type=checkbox]')) app.tick(); }, true);
})();
