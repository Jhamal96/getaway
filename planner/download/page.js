// Puts the steps for the device in hand first and keeps the rest one tap away.
const file = location.hostname === 'getaway.ajdapp.org' ? 'Getaway.apk' : 'Getaway-test.apk';
const ways = {
  android: { name: 'Android and Samsung DeX', steps: ['Download the app file.', 'Open it. If your phone asks, allow your browser to install apps.', 'Open Getaway and sign in.'], button: 'Download for Android', note: 'On a Samsung connected to a screen, the same app opens in DeX as a window you can resize. New versions arrive by themselves.' },
  iphone: { name: 'iPhone and iPad', steps: ['Open this page in Safari.', 'Tap Share, then Add to Home Screen.', 'Open Getaway from your Home Screen.'] },
  mac: { name: 'Mac', steps: ['In Safari, open Getaway in the browser, then choose File, Add to Dock.', 'In Chrome or Edge, open it and choose Install in the address bar.'] },
  windows: { name: 'Windows', steps: ['Open Getaway in Edge or Chrome.', 'Choose Install in the address bar.', 'Open it from the Start menu.'] },
};
const ua = navigator.userAgent, touchMac = /Mac/.test(ua) && navigator.maxTouchPoints > 1;
// DeX browsers ask for desktop pages, so a Linux desktop with Samsung's browser is treated as Android.
const here = /iPhone|iPad|iPod/.test(ua) || touchMac ? 'iphone' : /Android|SamsungBrowser/.test(ua) || navigator.userAgentData?.platform === 'Android' ? 'android' : /Mac/.test(ua) ? 'mac' : /Windows/.test(ua) ? 'windows' : 'android';
const body = k => { const w = ways[k];
  return `<ol>${w.steps.map(s => `<li>${s}</li>`).join('')}</ol>${w.button ? `<a class="btn ink wide" href="${file}" download>${w.button}</a>` : ''}${w.note ? `<p class="small">${w.note}</p>` : ''}`; };
const now = document.getElementById('now');
now.innerHTML = `<h2>${ways[here].name}</h2>${body(here)}`;
document.getElementById('rest').insertAdjacentHTML('beforeend', Object.keys(ways).filter(k => k !== here).map(k => `<details name="way"><summary>${ways[k].name}</summary><div>${body(k)}</div></details>`).join(''));

// Edge and Chrome on a computer can install straight from a button, so the steps are not needed there.
if (here === 'mac' || here === 'windows') addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  now.innerHTML = `<h2>${ways[here].name}</h2><p>Getaway opens in its own window and updates itself.</p><button class="btn ink wide" type="button">Install Getaway</button>`;
  now.querySelector('button').onclick = async ev => { ev.target.disabled = true; await e.prompt(); const { outcome } = await e.userChoice; if (outcome === 'accepted') now.innerHTML = '<h2>Getaway is installed</h2><p>Open it from your apps.</p>'; else now.innerHTML = `<h2>${ways[here].name}</h2>${body(here)}`; };
});
