// Turns a travel link, and whatever public HTML came back for it, into one trip plan.
// Everything here is read from the link or the page. Nothing is guessed: what is absent goes in `missing`.

import { completeness, fillRoom } from '../../shared/merge-plans.js';

const HOSTS = {
  cruise: ['royalcaribbean.com', 'carnival.com', 'ncl.com', 'princess.com', 'celebritycruises.com', 'msccruises.com', 'msccruisesusa.com', 'disneycruise.disney.go.com', 'virginvoyages.com', 'hollandamerica.com', 'cunard.com', 'vacationstogo.com', 'cruisecritic.com', 'cruiseline.com', 'cruisemapper.com'],
  stay: ['airbnb.com', 'vrbo.com', 'booking.com', 'hotels.com', 'marriott.com', 'hilton.com', 'hyatt.com', 'ihg.com', 'wyndhamhotels.com', 'choicehotels.com', 'accor.com', 'sandals.com', 'beaches.com'],
  car: ['enterprise.com', 'hertz.com', 'avis.com', 'budget.com', 'alamo.com', 'nationalcar.com', 'turo.com', 'sixt.com'],
  flight: ['delta.com', 'united.com', 'aa.com', 'southwest.com', 'jetblue.com', 'spirit.com', 'flyfrontier.com', 'alaskaair.com'],
  activity: ['viator.com', 'getyourguide.com', 'tripadvisor.com', 'shoreexcursionsgroup.com', 'visitflorida.com', 'miamiandbeaches.com', 'disneyworld.disney.go.com', 'universalorlando.com', 'seaworld.com'],
  other: ['expedia.com', 'travelocity.com', 'orbitz.com', 'kayak.com', 'priceline.com', 'skyscanner.com']
};
export const ALLOWED_HOSTS = Object.values(HOSTS).flat();
const onHost = (host, domain) => host === domain || host.endsWith('.' + domain);
const OURS = ['ajdapp.org', 'pages.dev', 'workers.dev', 'supabase.co'];
/** Any public website by name. Addresses by number, names that only exist on a private network, and our own servers are refused. */
export const hostAllowed = host => /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host) && !/\.(?:local|localhost|internal|intranet|lan|home|corp|private|test|invalid|example|onion|arpa)$/.test(host) && !OURS.some(d => onHost(host, d));

const NAMES = { 'royalcaribbean.com': 'Royal Caribbean', 'carnival.com': 'Carnival', 'ncl.com': 'Norwegian Cruise Line', 'princess.com': 'Princess Cruises', 'celebritycruises.com': 'Celebrity Cruises', 'msccruises.com': 'MSC Cruises', 'msccruisesusa.com': 'MSC Cruises', 'disneycruise.disney.go.com': 'Disney Cruise Line', 'virginvoyages.com': 'Virgin Voyages', 'hollandamerica.com': 'Holland America', 'vacationstogo.com': 'Vacations To Go', 'airbnb.com': 'Airbnb', 'vrbo.com': 'Vrbo', 'booking.com': 'Booking.com', 'hotels.com': 'Hotels.com', 'aa.com': 'American Airlines', 'flyfrontier.com': 'Frontier', 'alaskaair.com': 'Alaska Airlines', 'jetblue.com': 'JetBlue', 'nationalcar.com': 'National', 'getyourguide.com': 'GetYourGuide', 'shoreexcursionsgroup.com': 'Shore Excursions Group', 'ihg.com': 'IHG' };
function provider(host) {
  const domain = ALLOWED_HOSTS.find(d => onHost(host, d)) || host;
  // "www.booking.some-inn.co.uk" is Some-inn: the word before the ending, which may have two parts.
  const parts = domain.split('.'), word = ALLOWED_HOSTS.includes(domain) ? parts[0] : parts.at(parts.length > 2 && parts.at(-1).length === 2 && parts.at(-2).length <= 3 ? -3 : -2);
  return NAMES[domain] || title(word);
}

export function linkKind(raw) {
  const u = new URL(raw), host = u.hostname.toLowerCase(), path = u.pathname.toLowerCase();
  if (/excursion|\/tours?(?:[/-]|$)|\/activit|\/attraction/.test(path)) return 'activity';
  const known = Object.keys(HOSTS).find(k => k !== 'other' && HOSTS[k].some(d => onHost(host, d)));
  if (known) return known;
  if (/flight/.test(path)) return 'flight';
  if (/\/(?:cars?|carsearch|car-rental)\b/.test(path)) return 'car';
  if (/cruise/.test(path)) return 'cruise';
  if (/hotel|lodging|vacation-rental/.test(path)) return 'stay';
  // Any other site: its own name is the next best clue.
  if (/cruis|msc(?:croisieres|crociere)/.test(host)) return 'cruise';
  if (/airline|airways|flights?\b/.test(host)) return 'flight';
  if (/rent-?a-?car|car-?(?:rental|hire)/.test(host)) return 'car';
  if (/hotel|resort|hostel|villa|suites|lodge|vacation-?rental|\binns?\b/.test(host)) return 'stay';
  if (/excursion|tours?\b|tickets?\b/.test(host)) return 'activity';
  return 'other';
}

// ---- small readers -------------------------------------------------------

export function isoDate(value) {
  const s = String(value ?? '').trim();
  let m, y, mo, d;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|T|\s)/))) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/)) && +m[1] >= 2000 && +m[1] < 2100) [, y, mo, d] = m;
  else if ((m = s.match(/^(\d{2})(\d{2})(\d{4})$/))) [, mo, d, y] = m;
  else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, mo, d, y] = m;
  else return null;
  const date = new Date(Date.UTC(+y, +mo - 1, +d));
  return date.getUTCFullYear() === +y && date.getUTCMonth() === +mo - 1 && date.getUTCDate() === +d ? date.toISOString().slice(0, 10) : null;
}
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const nightsBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
export function clock(value) {
  const m = String(value ?? '').match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!m) return null;
  let h = +m[1];
  if (m[3]) h = h % 12 + (/pm/i.test(m[3]) ? 12 : 0);
  return h < 24 && +m[2] < 60 ? String(h).padStart(2, '0') + ':' + m[2] : null;
}
export function money(amount, currency, basis = null) {
  const n = typeof amount === 'number' ? amount : Number(String(amount ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e7 ? { amount_cents: Math.round(n * 100), currency: /^[A-Z]{3}$/.test(currency || '') ? currency : 'USD', basis, occupancy: null, taxes_included: null } : null;
}
export function priceText(text) {
  const m = String(text || '').match(/(?:US)?\$\s*(\d[\d,]*(?:\.\d{2})?)/);
  if (!m) return null;
  const near = text.slice(m.index, m.index + m[0].length + 40);
  const p = money(m[1].replace(/,/g, ''), 'USD', null);
  if (p && /double occupancy|based on (?:2|two) guests/i.test(text)) p.occupancy = 2;
  const basis = /per (?:person|guest|adult)|\/\s*(?:person|guest)|\bpp\b|\bavg pp\b/i.test(near) ? 'per_person' : /per night|\/\s*night|\bnightly\b/i.test(near) ? 'per_night' : /per day|\/\s*day/i.test(near) ? 'per_day' : /\btotal\b/i.test(near) ? 'total' : null;
  return p && { ...p, basis };
}
const text = v => typeof v === 'string' ? v.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim() || null : null;
const title = s => s.replace(/[-_+]+/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()).trim();
const list = v => v == null ? [] : Array.isArray(v) ? v : [v];
const picture = v => list(v).flatMap(x => typeof x === 'string' ? [x] : [x?.contentUrl || x?.url]).filter(x => typeof x === 'string' && x.startsWith('https://'));

const NCL_SHIPS = 'aqua|aura|bliss|breakaway|dawn|encore|epic|escape|gem|getaway|jade|jewel|joy|luna|pearl|prima|sky|spirit|star|sun|viva';
/** Norwegian writes a sailing as one code: ENCORE7MIA… is Norwegian Encore, 7 nights, from Miami. It can sit in the path or a parameter. */
export function norwegianCode(u) {
  const m = [u.searchParams.get('itineraryCode'), u.searchParams.get('itineraryCodes'), ...u.pathname.split('/')].map(x => String(x || '').match(new RegExp('^(' + NCL_SHIPS + '|pride_?amer(?:ica)?)(\\d{1,2})([A-Z]{3})[A-Z0-9]*$', 'i'))).find(Boolean);
  return m ? { full: m[0].toUpperCase(), ship: m[1].toUpperCase(), nights: Number(m[2]), port: m[3].toUpperCase() } : null;
}
// MSC names a sailing SE20270411MIAMIA: ship, date, first and last port. A code that isn't listed here leaves the ship to be typed in.
const MSC_SHIPS = { SE: 'Seaside', SH: 'Seashore', SC: 'Seascape', MR: 'Meraviglia', AM: 'World America', AS: 'World Asia', EU: 'World Europa', GR: 'Grandiosa', VI: 'Virtuosa', ER: 'Euribia', DI: 'Divina', PO: 'Poesia', MA: 'Magnifica' };
const PORTS = { MIA: 'Miami', NYC: 'New York', SEA: 'Seattle', BOS: 'Boston', TPA: 'Tampa', MSY: 'New Orleans', PCV: 'Port Canaveral', CPV: 'Port Canaveral', GLS: 'Galveston', HNL: 'Honolulu', BCN: 'Barcelona', SOU: 'Southampton', CPH: 'Copenhagen', NAP: 'Naples', MRS: 'Marseille', GOA: 'Genoa', CVV: 'Civitavecchia' };

// ---- the link itself: still useful when the site refuses us ---------------

export function readLink(raw) {
  const u = new URL(raw), host = u.hostname.toLowerCase(), q = {};
  // Some booking pages keep their choices after the #.
  const after = new URLSearchParams(u.hash.includes('=') ? u.hash.replace(/^#[^?]*\?|^#/, '') : '');
  for (const [k, v] of [...u.searchParams, ...after]) q[k.toLowerCase().replace(/[^a-z]/g, '')] ??= v;
  const pick = (...keys) => keys.map(k => q[k]).find(v => v != null && v !== '');
  const date = (...keys) => keys.map(k => isoDate(q[k])).find(Boolean) || null;
  const out = { kind: linkKind(raw), provider: provider(host) };
  out.start_date = date('checkin', 'checkindate', 'chkin', 'arrival', 'arrivaldate', 'startdate', 'saildate', 'sailingdate', 'departuredate', 'departdate', 'pickupdate', 'fromdate', 'd');
  out.end_date = date('checkout', 'checkoutdate', 'chkout', 'departure', 'enddate', 'returndate', 'dropoffdate', 'todate');
  const inPath = [...u.pathname.matchAll(/\d{4}-\d{2}-\d{2}/g)].map(m => isoDate(m[0])).filter(Boolean);
  out.start_date ||= inPath[0] || null;
  if (inPath[1]) out.end_date ||= inPath[1];
  const adults = Number(pick('adults', 'groupadults', 'numadults', 'numguests', 'guests', 'numberofguests') ?? u.pathname.match(/\/(\d+)adults/)?.[1]);
  const children = Number(pick('children', 'groupchildren', 'numchildren')) || 0;
  if (Number.isInteger(adults) && adults > 0 && adults + children <= 60) out.guests = adults + children;
  const nights = u.pathname.match(/\b(\d{1,2})[-_](night|day)s?\b/i);
  if (nights && out.kind === 'cruise') out.nights = Number(nights[1]);
  else if (out.kind === 'cruise' && /^\d{1,2}$/.test(pick('nights', 'duration') || '') && +pick('nights', 'duration') > 0) out.nights = Number(pick('nights', 'duration'));
  if (onHost(host, 'carnival.com')) {
    const m = u.pathname.match(/^\/itinerary\/([^/]+)\/([^/]+)\/([a-z0-9-]+)\/(\d+)-days/i);
    if (m) Object.assign(out, { name: title(m[1]), departure_port: title(m[2]), ship: 'Carnival ' + title(m[3]), nights: Number(m[4]) });
  } else if (onHost(host, 'royalcaribbean.com') || onHost(host, 'celebritycruises.com')) {
    const m = u.pathname.match(/\/(?:itinerary\/)?(\d+)-night-(.+?)-from-(.+?)-on-([a-z0-9-]+)/i);
    if (m) {
      const royal = onHost(host, 'royalcaribbean.com');
      // Royal Caribbean links write "icon"; the ship is "Icon of the Seas".
      const ship = title(m[4].replace(/-[A-Z]{2}\d.*$/, ''));
      Object.assign(out, { name: m[1] + ' Night ' + title(m[2]), departure_port: title(m[3]), ship: royal ? ship + (/of the seas/i.test(ship) ? '' : ' of the Seas') : ship, nights: Number(m[1]) });
    }
  }
  if (onHost(host, 'ncl.com')) {
    const code = norwegianCode(u), page = u.pathname.match(/\/cruise-ships?\/((?:norwegian-[a-z]+)|pride-of-america)(?:\/|$)/i)?.[1];
    if (page) out.ship = title(page.toLowerCase()).replace(' Of ', ' of ');
    if (code) {
      const ship = /^pride/i.test(code.ship) ? 'Pride of America' : 'Norwegian ' + title(code.ship.toLowerCase());
      Object.assign(out, { ship, nights: code.nights, departure_port: PORTS[code.port] || null, name: code.nights + ' Night Cruise on ' + ship });
    }
  }
  if (/(?:^|\.)msc(?:cruises|crociere|croisieres|cruceros|kreuzfahrten)/.test(host)) {
    out.kind = out.kind === 'activity' ? out.kind : 'cruise'; out.provider = 'MSC Cruises';
    let whole = u.href; try { whole = decodeURIComponent(whole); } catch { /* read it as pasted */ }
    const m = whole.match(/(?:^|[^A-Z0-9])([A-Z]{2})(20\d{6})([A-Z]{3})([A-Z0-9]{3})(?![A-Z0-9])/i), named = whole.match(/\bmsc-((?:world-)?[a-z]+)/i)?.[1]?.toLowerCase().replace('-', ' ');
    const code = (m?.[1] || pick('ship', 'ships', 'shipcode', 'shipcd') || '').toUpperCase(), word = Object.values(MSC_SHIPS).concat('Seaview', 'Bellissima', 'Preziosa', 'Splendida', 'Fantasia', 'Musica', 'Orchestra', 'Opera', 'Armonia', 'Sinfonia', 'Lirica').find(x => x.toLowerCase() === named);
    const ship = MSC_SHIPS[code] || word;
    if (ship) out.ship = 'MSC ' + ship;
    if (m) { out.start_date = isoDate(m[2]) || out.start_date; out.departure_port = PORTS[m[3].toUpperCase()] || null; }
    else out.departure_port = PORTS[(pick('embkport', 'embkportcode', 'departureport', 'port') || '').toUpperCase()] || null;
    if (ship) out.name = (out.nights ? out.nights + ' Night Cruise on ' : 'Cruise on ') + out.ship;
  }
  // Sites that refuse to be read often still spell the place, model or tour out in the address.
  const part = u.pathname.split('/').filter(Boolean).map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  const town = s => title(s.replace(/-([a-z]{2})$/i, (x, st) => ', ' + st.toUpperCase()));
  if (onHost(host, 'turo.com')) {
    const i = part.findIndex(x => /-rental$/.test(x));
    if (i >= 0 && /^\d+$/.test(part[i + 5] || '')) Object.assign(out, { pickup: town(part[i + 2]), model: [part[i + 3], part[i + 4]].map(x => title(x).replace(/\b(Bmw|Gmc|Suv)\b/g, w => w.toUpperCase())).join(' ') });
    out.start_time = clock(pick('starttime')); out.end_time = clock(pick('endtime'));
  } else if (onHost(host, 'viator.com')) {
    const i = part.indexOf('tours');
    if (i >= 0 && part[i + 2]) Object.assign(out, { place: title(part[i + 1]), name: title(part[i + 2]) });
  } else if (onHost(host, 'booking.com')) {
    const m = u.pathname.match(/^\/hotel\/[a-z]{2}\/([^/.]+)/i);
    if (m) out.name = title(m[1]);
  }
  if (out.kind === 'flight') {
    // Expedia: leg1=from:ATL,to:MIA,departure:03/06/2027TANYT
    const legs = [1, 2, 3, 4].map(n => u.searchParams.get('leg' + n)?.match(/from:.*?\b([A-Z]{3})\b.*?,to:.*?\b([A-Z]{3})\b.*?,departure:([\d/]+)/)).filter(Boolean).map(m => ({ number: null, from: m[1], to: m[2], date: isoDate(m[3]), depart: null, arrive: null }));
    if (legs.length) { out.legs = legs; out.start_date ||= legs[0].date; if (legs.length > 1) out.end_date ||= legs.at(-1).date; }
    const travelers = pick('passengers')?.match(/adults:(\d+)(?:.*?children:(\d+))?/);
    if (travelers) out.guests = Number(travelers[1]) + Number(travelers[2] || 0);
    const m = u.pathname.match(/\/([A-Z]{3})-([A-Z]{3})(?:\/|$)/);
    const from = m?.[1] || pick('origin', 'from', 'origincity', 'departureairport', 'f'), to = m?.[2] || pick('destination', 'to', 'destinationcity', 'arrivalairport', 't');
    if (!legs.length && /^[A-Za-z]{3}$/.test(from || '') && /^[A-Za-z]{3}$/.test(to || '')) {
      const [a, b] = [from.toUpperCase(), to.toUpperCase()];
      out.legs = [{ number: null, from: a, to: b, date: out.start_date, depart: null, arrive: null }];
      if (out.end_date) out.legs.push({ number: null, from: b, to: a, date: out.end_date, depart: null, arrive: null });
    }
  }
  return out;
}

// ---- schema.org blocks published for search engines ------------------------

export function flattenLd(blocks) {
  const out = [], seen = new Set();
  (function walk(v, depth) {
    if (!v || typeof v !== 'object' || depth > 8 || seen.has(v) || out.length > 400) return;
    seen.add(v);
    if (Array.isArray(v)) return v.forEach(x => walk(x, depth + 1));
    if (v['@type']) out.push(v);
    Object.values(v).forEach(x => walk(x, depth + 1));
  })(blocks, 0);
  return out;
}
const isType = (node, ...names) => list(node['@type']).some(t => names.includes(String(t).replace(/^.*[/#]/, '')));
function offerPrice(node) {
  for (const o of list(node?.offers)) {
    const spec = list(o?.priceSpecification)[0] || {};
    const unit = String(spec.unitText || spec.unitCode || '').toLowerCase();
    const p = money(o?.price ?? o?.lowPrice ?? spec.price, o?.priceCurrency || spec.priceCurrency, /night|day/.test(unit) ? 'per_night' : /person|guest/.test(unit) ? 'per_person' : null);
    if (p) return p;
  }
  return null;
}
const address = a => typeof a === 'string' ? text(a) : a ? [a.streetAddress, a.addressLocality, a.addressRegion, typeof a.addressCountry === 'object' ? a.addressCountry?.name : a.addressCountry].map(text).filter(Boolean).join(', ') || null : null;

export function readLd(blocks) {
  const nodes = flattenLd(blocks), out = { rooms: [], itinerary: [], excursions: [], legs: [], images: [] };
  const main = nodes.find(n => isType(n, 'VacationRental', 'Hotel', 'LodgingBusiness', 'Resort', 'Apartment', 'House', 'BedAndBreakfast', 'TouristTrip', 'BoatTrip', 'Trip', 'Event', 'TouristAttraction', 'Car')) || nodes.find(n => isType(n, 'Product'));
  if (main) {
    out.name = text(main.name);
    out.description = text(main.description);
    out.images = picture(main.image).slice(0, 16);
    out.place = address(main.address || main.location?.address) || text(main.location?.name);
    out.start_date = isoDate(main.startDate || main.departureTime);
    out.end_date = isoDate(main.endDate || main.arrivalTime);
    out.start_time = clock(main.checkinTime);
    out.end_time = clock(main.checkoutTime);
    out.price = offerPrice(main);
    out.capacity = Number(main.occupancy?.value ?? main.occupancy?.maxValue ?? list(main.containsPlace)[0]?.occupancy?.value) || null;
    list(main.itinerary?.itemListElement || main.itinerary).forEach((e, i) => {
      const place = text((e?.item || e)?.name);
      if (place) out.itinerary.push({ day: Number(e?.position) || i + 1, place });
    });
  }
  for (const n of nodes) {
    if (isType(n, 'HotelRoom', 'Suite') && text(n.name)) out.rooms.push({ category: null, name: text(n.name), description: text(n.description), capacity: Number(n.occupancy?.value ?? n.occupancy?.maxValue) || null, price: offerPrice(n), images: picture(n.image).slice(0, 6) });
    if (isType(n, 'Flight')) {
      const port = a => text(a?.iataCode) || text(a?.name);
      out.airline ||= text(n.provider?.name || n.airline?.name || n.seller?.name);
      out.legs.push({ number: text(String(n.flightNumber ?? '')), from: port(n.departureAirport), to: port(n.arrivalAirport), date: isoDate(n.departureTime), depart: clock(String(n.departureTime ?? '').split('T')[1]), arrive: clock(String(n.arrivalTime ?? '').split('T')[1]) });
    }
  }
  for (const l of nodes.filter(n => isType(n, 'ItemList'))) for (const e of list(l.itemListElement)) {
    const item = e?.item && typeof e.item === 'object' ? e.item : e;
    if (item && isType(item, 'Product', 'TouristTrip', 'Event', 'TouristAttraction') && text(item.name)) out.excursions.push({ name: text(item.name), port: null, date: null, duration: null, description: text(item.description), price: offerPrice(item), images: picture(item.image).slice(0, 4), url: typeof item.url === 'string' ? item.url : null });
  }
  return out;
}

// A dollar amount directly after its label, e.g. "Taxes, fees and port expenses $182.40 per person".
function labelled(body, label) {
  const m = String(body || '').match(new RegExp('(?:' + label.source + ')(?=(?:US)?\\$\\s*\\d)', 'i'));
  return m ? priceText(body.slice(m.index + m[0].length, m.index + m[0].length + 70)) : null;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function finalPayment(body) {
  const m = String(body || '').match(/final payment[^.]{0,40}?\b(?:([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{4})|(\d{1,2}\/\d{1,2}\/\d{4}))/);
  if (!m) return null;
  return m[4] ? isoDate(m[4]) : isoDate(m[3] + '-' + (MONTHS.indexOf(m[1].toLowerCase()) + 1) + '-' + m[2]);
}

// ---- one plan --------------------------------------------------------------

/**
 * @param {string} url final page address, or the pasted link when the site refused
 * @param {{title?:string,description?:string,images?:string[],cabins?:object[],hotelRooms?:object[],days?:object[],excursions?:object[],ld?:object[],price?:object|null,ship?:string}|null} page null when blocked
 */
export function buildPlan(url, page) {
  const link = readLink(url), p = page || {}, ld = readLd(p.ld || []);
  const line = p.line || null, seen = flattenLd(p.ld || []), says = (...types) => seen.some(n => isType(n, ...types));
  // A site we don't know: what it tells search engines settles what this is.
  const kind = link.kind !== 'other' ? link.kind : says('Hotel', 'LodgingBusiness', 'VacationRental', 'Resort', 'BedAndBreakfast', 'Apartment', 'House') ? 'stay' : says('Flight') ? 'flight' : says('Event', 'TouristAttraction', 'TouristTrip') ? 'activity' : says('Car') ? 'car' : /\bcruise\b/i.test(p.title || '') ? 'cruise' : 'other';
  let start = link.start_date || ld.start_date || line?.start_date || null, end = line?.end_date || link.end_date || ld.end_date || null;
  // The line's own schedule wins over days read from the page text, but keeps the page's photos.
  const days = line?.days?.length ? line.days.map(d => ({ ...d, destination: d.place, images: d.images?.length ? d.images : (p.days || []).find(x => x.day === d.day)?.images || [] })) : p.days || [];
  const lastDay = days.length ? Math.max(...days.map(d => d.day)) : 0;
  // A published day-by-day list is firmer than the "7-days" in a link.
  let nights = lastDay > 1 ? lastDay - 1 : line?.nights ?? link.nights ?? null;
  if (!end && start && nights && kind === 'cruise') end = addDays(start, nights);
  if (start && end && end < start) end = null;
  if (start && end) nights = nightsBetween(start, end);

  const itinerary = days.length ? days.map(d => {
    const times = (d.time || '').match(/\d{1,2}:\d{2}\s*(?:AM|PM)/gi) || [];
    if (line?.days?.length) return { day: d.day, date: d.date || (start ? addDays(start, d.day - 1) : null), place: d.place, arrive: d.arrive, depart: d.depart, images: d.images };
    const departs = /departs?/i.test(d.time || '');
    return { day: d.day, date: d.date || (start ? addDays(start, d.day - 1) : null), place: d.destination, arrive: departs ? null : clock(times[0]), depart: departs ? clock(times[0]) : clock(times[1]), images: d.images || [] };
  }) : ld.itinerary.map(d => ({ ...d, date: start ? addDays(start, d.day - 1) : null, arrive: null, depart: null, images: [] }));

  const room = r => ({ category: r.category || null, name: r.cabin_name || r.name, description: r.description || null, capacity: r.capacity || null, sold_out: r.sold_out ?? null, price: r.price?.amount ? money(r.price.amount, r.price.currency, 'per_person') : r.price?.amount_cents ? r.price : null, images: r.images || [],
    code: r.code || null, size_sqft: r.size_sqft || null, decks: r.decks || null, location: r.location || null, amenities: r.amenities || [], available: r.available ?? null, assigned: r.assigned ?? null, total: r.total || null, guest_fares: r.guest_fares || null, gratuities: r.gratuities || null, guest_costs: r.guest_costs || null, insurance: r.insurance || null, deposit: r.deposit || null });
  const rooms = (kind === 'cruise' ? [...(line?.rooms || []), ...(p.cabins || [])] : kind === 'stay' ? [...ld.rooms, ...(p.hotelRooms || [])] : []).map(room).reduce((all, r) => {
    const same = all.find(x => x.name.toLowerCase() === r.name.toLowerCase());
    if (!same) all.push(r);
    else { fillRoom(same, r); if (!same.price && r.price && !same.sold_out) Object.assign(same, { price: r.price, total: r.total, guest_fares: r.guest_fares, guest_costs: r.guest_costs, insurance: r.insurance, deposit: r.deposit }); }
    return all;
  }, []);

  const plan = {
    kind, name: kind === 'flight' ? link.legs?.length ? link.legs[0].from + ' to ' + link.legs[0].to : null : ld.name || line?.name || (link.name && kind === 'cruise' ? link.name : text(p.title)) || link.name || link.model || null, provider: link.provider, source_url: url,
    start_date: start, end_date: end,
    start_time: ld.start_time || link.start_time || (kind === 'cruise' ? itinerary.find(d => d.day === 1)?.depart : null) || null,
    end_time: ld.end_time || link.end_time || (kind === 'cruise' && lastDay ? itinerary.find(d => d.day === lastDay && d.arrive)?.arrive : null) || null,
    nights, guests: link.guests ?? null, capacity: ld.capacity || null,
    place: ld.place || line?.place || link.place || null, description: ld.description || text(p.description), images: [...new Set([...(line?.images || []), ...ld.images, ...(p.images || [])])].slice(0, 16),
    price: p.price || ld.price || line?.price || p.metaPrice || null, deposit: line?.deposit || labelled(p.text, /\bdeposit\b[^$.]{0,40}/i), final_payment_date: line?.final_payment_date || finalPayment(p.text), rooms, itinerary, excursions: line?.excursions?.length ? line.excursions : p.excursions?.length ? p.excursions : ld.excursions,
    cruise: kind === 'cruise' ? { ship: line?.ship || text(p.ship) || link.ship || null, departure_port: line?.departure_port || link.departure_port || itinerary[0]?.place || null, sailings: line?.sailings || [], choices: line?.choices || [], excursion_ports: line?.excursion_ports || [], taxes_fees: line?.taxes_fees || labelled(p.text, /tax(?:es)?,?\s*(?:&|and)?\s*(?:port\s*)?(?:fees|expenses)[^$.]{0,60}/i) } : null,
    car: kind === 'car' ? { company: link.provider, model: link.model || ld.name || null, pickup: link.pickup || null, dropoff: null } : null,
    flight: kind === 'flight' ? { airline: ld.airline || (HOSTS.flight.some(d => onHost(new URL(url).hostname, d)) ? link.provider : null), legs: ld.legs.length ? ld.legs : link.legs || [] } : null
  };
  if (kind === 'activity' && !plan.price && plan.excursions.length === 1) plan.price = plan.excursions[0].price;
  Object.assign(plan, completeness(plan));
  plan.blocked = !page;
  return plan;
}
