// The Worker behind getaway.ajdapp.org. It shows the planner from the live Pages project at the root of the address.
// Undo a release by putting the previous commit on the `live` branch; undo the switch itself by rolling this Worker back.
const FROM = 'https://getaway-live.pages.dev', OLD = new Set(['local.html', 'local', 'app.js', 'styles.css', 'icon.svg', 'manifest.webmanifest']);

export default {
  async fetch(req) {
    const u = new URL(req.url), p = u.pathname;
    const go = to => Response.redirect(new URL(to + u.search, u.origin).href, 302);
    if (p === '/local.html') return go('/old/local.html'); // the older browser-only planner, kept so people can still export from it
    if (p === '/planner' || p.startsWith('/planner/')) return go(p.slice(8) || '/');
    let path = '/planner' + p;
    if (p.startsWith('/api/')) path = p;
    else if (p.startsWith('/old/')) {
      if (!OLD.has(p.slice(5))) return new Response('Not found', { status: 404 });
      path = p.slice(4);
    }
    const r = await fetch(new Request(FROM + path + u.search, req), { redirect: 'manual' });
    const to = r.headers.get('location');
    if (!to) return r;
    const next = new URL(to, FROM + path), out = new Response(r.body, r);
    if (next.origin === FROM) out.headers.set('location', path.startsWith('/planner') ? next.pathname.replace(/^\/planner/, '') + next.search : '/old' + next.pathname);
    return out;
  },
};
