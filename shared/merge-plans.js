// Combines plans read from several links. Shared by the import endpoint and the page; no dependencies.
// Gaps are filled from any link. Disagreements are listed in `conflicts`, never settled silently.

const WANTED = {
  cruise: ['name', 'start_date', 'end_date', 'ship', 'departure_port', 'itinerary', 'rooms', 'room_prices', 'excursions'],
  stay: ['name', 'place', 'start_date', 'end_date', 'guests', 'price'],
  car: ['company', 'model', 'pickup', 'dropoff', 'start_date', 'end_date', 'price'],
  flight: ['airline', 'legs', 'flight_times', 'start_date', 'end_date', 'price'],
  activity: ['name', 'start_date', 'excursions', 'price'],
  other: ['name', 'start_date', 'end_date', 'price']
};
const has = v => Array.isArray(v) ? v.length > 0 : v != null && v !== '';

/** Add what a second description of the same room knows. Prices stay with whoever quoted them. */
export function fillRoom(room, other) {
  for (const f of ['description', 'capacity', 'images', 'code', 'size_sqft', 'decks', 'location', 'amenities', 'available', 'assigned', 'gratuities']) if (!has(room[f]) && has(other[f])) room[f] = structuredClone(other[f]);
}

/** Which details this kind of item needs, split into those present and those someone must add. */
export function completeness(plan) {
  const value = f => f === 'room_prices' ? plan.rooms.filter(r => r.price) : f === 'flight_times' ? (plan.flight?.legs || []).filter(l => l.depart) : plan.cruise?.[f] ?? plan.car?.[f] ?? plan.flight?.[f] ?? plan[f];
  // A port's list prices each outing, so there is no single price to ask for.
  const wanted = plan.kind === 'activity' ? WANTED.activity.filter(f => f !== (plan.excursions.length > 1 ? 'price' : 'excursions')) : WANTED[plan.kind];
  return { found: wanted.filter(f => has(value(f))), missing: wanted.filter(f => !has(value(f))) };
}

const key = s => String(s || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/^(?:relaxaway|carnival) /, '').trim();
const port = s => key(String(s || '').split(',')[0]);
const samePort = (a, b) => !!port(a) && port(a) === port(b);
const sameMoney = (a, b) => a.amount_cents === b.amount_cents && a.currency === b.currency && (a.basis || null) === (b.basis || null);
// "Firenze" and "Carnival Firenze" are one ship.
const sameShip = (a, b) => { const [x, y] = [' ' + key(a) + ' ', ' ' + key(b) + ' ']; return x.includes(y) || y.includes(x); };

/** Why b can't be the same booking as a, or null. */
function mismatch(a, b) {
  if (a.kind !== b.kind) return null;
  if (a.kind === 'cruise' && a.cruise?.ship && b.cruise?.ship && !sameShip(a.cruise.ship, b.cruise.ship)) return 'different ship';
  if (a.start_date && b.start_date && a.start_date !== b.start_date) return 'different dates';
  return null;
}

// A pasted tour link becomes an outing even when only its address could be read.
const outings = p => p.excursions.length ? p.excursions : p.kind === 'activity' && p.name ? [{ name: p.name, port: p.place, date: p.start_date, duration: null, description: p.description, price: p.price, child_price: null, images: p.images.slice(0, 4), url: p.source_url }] : [];

/** Merge plans the organizer says belong to one item. The first link leads. */
export function mergePlans(plans) {
  const lead = plans.find(p => ['cruise', 'stay', 'car', 'flight'].includes(p.kind)) || plans[0];
  const ordered = [lead, ...plans.filter(p => p !== lead)], out = structuredClone(lead);
  const conflicts = [], set_aside = [], field_sources = {};
  const from = p => ({ source_url: p.source_url, provider: p.provider });

  // What is settled so far, so an undated first link can't let two different sailings in behind it.
  const settled = { kind: lead.kind, start_date: lead.start_date, cruise: { ship: lead.cruise?.ship }, by: { start_date: from(lead), ship: from(lead) } };
  const same = ordered.filter(p => {
    if (p === lead || p.kind !== lead.kind) return p === lead;
    const reason = mismatch(settled, p);
    if (!reason) {
      if (!settled.start_date && p.start_date) { settled.start_date = p.start_date; settled.by.start_date = from(p); }
      if (!settled.cruise.ship && p.cruise?.ship) { settled.cruise.ship = p.cruise.ship; settled.by.ship = from(p); }
    }
    if (reason) {
      set_aside.push({ ...from(p), reason });
      const [field, label, read] = reason === 'different ship' ? ['ship', 'Ship', x => x.cruise.ship] : ['start_date', 'Start date', x => x.start_date];
      const known = conflicts.find(c => c.field === field), option = { value: read(p), ...from(p) };
      // Picking the other value means another sailing: merge again with that link first, so its own fares come with it.
      if (known) known.options.push(option);
      else conflicts.push({ field, label, value: read(settled), options: [{ value: read(settled), ...settled.by[field] }, option], remerge: true });
    }
    return !reason;
  });
  const extras = ordered.filter(p => p.kind !== lead.kind);

  function take(field, label, read, write, equal = (a, b) => a === b) {
    const options = same.map(p => ({ value: read(p), ...from(p) })).filter(o => has(o.value));
    if (!options.length) return;
    write(options[0].value);
    field_sources[field] = options[0].source_url;
    const distinct = options.filter((o, i) => options.findIndex(x => equal(x.value, o.value)) === i);
    if (label && distinct.length > 1) conflicts.push({ field, label, value: options[0].value, options: distinct });
  }
  const plain = (f, label, equal) => take(f, label, p => p[f], v => { out[f] = v; }, equal);
  // Names and descriptions are worded differently everywhere, so the first is kept without asking.
  for (const f of ['name', 'place', 'description', 'capacity']) plain(f, null);
  for (const [f, label] of [['start_date', 'Start date'], ['end_date', 'End date'], ['start_time', 'Start time'], ['end_time', 'End time'], ['guests', 'Guests'], ['final_payment_date', 'Final payment date']]) plain(f, label);
  plain('price', 'Price', sameMoney);
  plain('deposit', 'Deposit', sameMoney);
  out.nights = out.start_date && out.end_date ? Math.round((Date.parse(out.end_date) - Date.parse(out.start_date)) / 864e5) : same.map(p => p.nights).find(has) ?? null;

  const sub = (box, f, label, equal) => out[box] && take(f, label, p => p[box]?.[f], v => { out[box][f] = v; }, equal);
  sub('cruise', 'ship', null); sub('cruise', 'departure_port', 'Departure port', samePort); sub('cruise', 'sailings', null); sub('cruise', 'taxes_fees', 'Taxes and fees', sameMoney);
  for (const [f, label] of [['company', 'Rental company'], ['model', 'Car'], ['pickup', 'Pickup'], ['dropoff', 'Drop-off']]) sub('car', f, label, (a, b) => key(a) === key(b));
  sub('flight', 'airline', 'Airline', (a, b) => key(a) === key(b));
  if (out.flight) {
    // The fullest set of legs wins: a page with times beats a search link with only cities.
    const best = [...same].sort((a, b) => score(b) - score(a))[0];
    out.flight.legs = structuredClone(best.flight?.legs || []);
    if (out.flight.legs.length) field_sources.legs = best.source_url;
  }

  const days = [...same].sort((a, b) => b.itinerary.length - a.itinerary.length)[0];
  if (days.itinerary.length) field_sources.itinerary = days.source_url;
  out.itinerary = structuredClone(days.itinerary);
  for (const d of out.itinerary) for (const p of same) {
    const twin = p.itinerary.find(x => x.day === d.day && samePort(x.place, d.place));
    if (!twin) continue;
    d.arrive ||= twin.arrive; d.depart ||= twin.depart; d.date ||= twin.date;
    if (!d.images.length) d.images = twin.images;
  }

  out.rooms = [];
  for (const p of same) for (const r of p.rooms) {
    const twin = out.rooms.find(x => key(x.name) === key(r.name));
    if (!twin) { out.rooms.push({ ...structuredClone(r), source_url: p.source_url }); continue; }
    fillRoom(twin, r);
  }
  for (const r of out.rooms) {
    const quotes = same.map(p => ({ room: p.rooms.find(x => key(x.name) === key(r.name)), from: from(p) })).filter(q => q.room?.price), options = quotes.map(q => ({ value: q.room.price, ...q.from }));
    if (!options.length) continue;
    r.price = options[0].value; for (const f of ['total', 'guest_fares', 'guest_costs', 'insurance', 'deposit']) r[f] = quotes[0].room[f] || null; r.available = quotes[0].room.available ?? null; r.source_url = options[0].source_url; if (r.sold_out) r.sold_out = false;
    const distinct = options.filter((o, i) => options.findIndex(x => sameMoney(x.value, o.value)) === i);
    if (distinct.length > 1) conflicts.push({ field: 'rooms', item: r.name, label: r.name + ' price', value: r.price, options: distinct });
  }

  out.excursions = [];
  for (const p of [...same, ...extras.filter(p => p.kind === 'activity')]) for (const x of outings(p)) {
    const stop = out.itinerary.find(d => samePort(d.place, x.port));
    const item = { ...structuredClone(x), port: stop?.place || x.port, date: x.date || stop?.date || null };
    const twin = out.excursions.find(y => (x.url && y.url === x.url && key(y.name) === key(x.name)) || (key(y.name) === key(x.name) && samePort(y.port, item.port)));
    if (!twin) out.excursions.push(item);
    else for (const f of Object.keys(item)) if (!has(twin[f])) twin[f] = item[f];
  }
  if (out.cruise) out.cruise.excursion_ports = [...same, ...extras].flatMap(p => p.cruise?.excursion_ports || []).filter((x, i, all) => all.findIndex(y => samePort(y.port, x.port)) === i);
  for (const p of extras) if (p.kind !== 'activity') set_aside.push({ ...from(p), reason: 'different kind of booking' });

  out.images = [...new Set([...same, ...extras.filter(p => p.kind === 'activity')].flatMap(p => p.images))].slice(0, 24);
  out.source_url = lead.source_url;
  out.blocked = plans.every(p => p.blocked);
  return Object.assign(out, completeness(out), { conflicts, set_aside, field_sources, sources: plans.map(p => ({ ...from(p), kind: p.kind, blocked: !!p.blocked, not_found: !!p.not_found })) });
}
const score = p => (p.flight?.legs || []).reduce((n, l) => n + 1 + (l.depart ? 4 : 0) + (l.number ? 2 : 0), 0);

/** Sort freshly pasted links into items: links about the same booking are merged, the rest stay apart. */
export function groupPlans(plans) {
  const groups = [];
  for (const p of plans.filter(p => p.kind !== 'activity')) {
    const home = groups.find(g => g[0].kind === p.kind && g.every(x => together(x, p)));
    home ? home.push(p) : groups.push([p]);
  }
  for (const p of plans.filter(p => p.kind === 'activity')) {
    const stops = p.excursions.length ? p.excursions.map(x => x.port) : [p.place];
    const cruise = groups.find(g => g[0].kind === 'cruise' && g.some(c => c.itinerary.some(d => stops.some(s => samePort(s, d.place)))));
    cruise ? cruise.push(p) : groups.push([p]);
  }
  return groups.map(mergePlans);
}
function together(a, b) {
  if (mismatch(a, b)) return false;
  if (a.kind === 'cruise') return !!a.cruise?.ship && !!b.cruise?.ship && (a.start_date === b.start_date || !a.start_date || !b.start_date);
  // Two rentals or hotels are usually options to compare, so they join only when the name matches.
  if (a.kind === 'stay') return !!key(a.name) && key(a.name) === key(b.name);
  if (a.kind === 'flight') { const r = p => (p.flight?.legs || []).map(l => l.from + l.to + l.date).join(); return !!r(a) && r(a) === r(b) && (!a.flight.airline || !b.flight.airline || a.flight.airline === b.flight.airline); }
  return false;
}
