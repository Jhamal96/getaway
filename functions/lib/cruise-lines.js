// Fares, sailing dates and excursions that cruise lines load after their page opens.
// These are the lines' own public, signed-out data addresses, on the same site as the pasted link.
import { money, isoDate, clock } from './trip-plan.js';

const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
const fare = (value, currency, included, occupancy) => { const p = money(value, currency, 'per_person'); return p && { ...p, occupancy, taxes_included: included }; };

// ---- Carnival ---------------------------------------------------------------

export function carnivalSailing(u) {
  const m = u.pathname.match(/^\/itinerary\/[^/]+\/[^/]+\/[a-z0-9-]+\/(\d+)-days\/([a-z0-9]+)/i);
  const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]));
  const code = (m?.[2] || q.itincode || q.itinerarycode || '').toUpperCase(), days = m?.[1] || q.durdays;
  if (!/^[A-Z0-9]{2,5}$/.test(code) || !/^\d{1,2}$/.test(days || '')) return null;
  const port = (q.itinportcode || q.embkcode || '').toUpperCase(), guests = Number(q.numguests);
  return { code, days, port: /^[A-Z]{3}$/.test(port) ? port : '', date: isoDate(q.saildate), guests: guests > 0 && guests <= 8 ? guests : 2, currency: /^[A-Z]{3}$/.test(q.currency || '') ? q.currency : 'USD' };
}
const CARNIVAL = 'https://www.carnival.com';
export const portSlug = name => strip(name).toLowerCase().replace(/[™®]/g, '').replace(/^relaxaway,?\s*/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function outing(r, port, date) {
  const x = r.shoreExData || {}, unit = { H: 'hours', M: 'minutes', D: 'days' }[x.durationType];
  const image = r.images?.find(g => /^\/shop\/medias\//.test(g?.url || ''));
  return {
    name: strip(r.name), port, date, duration: x.durationAmount && unit ? x.durationAmount + ' ' + (x.durationAmount === 1 ? unit.slice(0, -1) : unit) : null,
    description: short(strip(r.summary || r.description), 220) || null, activity_level: x.activityLevel?.name || null,
    // Carnival labels these "Starting at" and lists an adult and a child price, so they are per person.
    price: money(r.price?.value, r.price?.currencyIso, 'per_person'), child_price: money(x.childBasePriceData?.value, x.childBasePriceData?.currencyIso, 'per_person'),
    images: image ? [CARNIVAL + image.url] : [], url: /^\/shore-excursions\//.test(r.url || '') ? CARNIVAL + r.url : null
  };
}
// A pasted excursion link: one port's list, or one outing from it.
async function carnivalPort(slug, item, get) {
  const page = (await get(CARNIVAL + '/shop/plp/search/' + slug + '?rootCategoryCode=shoreex'))?.productCategorySearchPageData;
  if (!page?.results?.length) return null;
  const port = strip(page.results[0].shoreExData?.portData?.name) || null;
  const all = page.results.map(r => outing(r, port, null)), one = item && all.find(x => x.url?.endsWith('/' + item));
  if (item && !one) return null;
  return { name: one ? one.name : port + ' excursions', place: port, price: one?.price || null, excursions: one ? [one] : all, excursion_ports: [{ port, date: null, total: page.pagination?.totalNumberOfResults ?? all.length, url: CARNIVAL + '/shore-excursions/' + slug }], rooms: [], days: [], sailings: [] };
}

async function carnival(u, get) {
  const outingLink = u.pathname.match(/^\/shore-excursions\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/i);
  if (outingLink) return carnivalPort(outingLink[1].toLowerCase(), outingLink[2]?.toLowerCase(), get);
  const s = carnivalSailing(u);
  if (!s) return null;
  const query = new URLSearchParams({ currency: s.currency, durationDays: s.days, embarkPortCode: s.port, itineraryCode: s.code, numberOfGuests: String(s.guests) });
  if (s.date) query.set('sailDate', s.date.slice(5, 7) + s.date.slice(8) + s.date.slice(0, 4));
  const data = await get(CARNIVAL + '/cruisesearch/api/search/itinerary?' + query);
  const it = data?.itineraries?.find(x => x.code === s.code);
  if (!it) return null;
  // Unknown on purpose. Carnival's page says "Taxes and fees are included", but its data says "NotIncluded" with a tax of 0,
  // and the fare for one guest is exactly twice the fare for two, which a tax-inclusive fare would not be.
  const included = null;
  const sailing = s.date && it.sailings?.find(x => isoDate(x.departureDate) === s.date);
  const lead = it.leadSailing, sameDay = s.date && isoDate(lead?.departureDate) === s.date;
  const labels = { interior: 'Interior', oceanview: 'Oceanview', balcony: 'Balcony', suite: 'Suite' };
  const out = {
    name: strip(it.itineraryTitle), ship: strip(it.shipName), departure_port: strip(it.departurePortName),
    start_date: sailing ? isoDate(sailing.departureDate) : null, end_date: sailing ? isoDate(sailing.arrivalDate) : null,
    rooms: sailing ? Object.entries(labels).filter(([k]) => sailing.rooms?.[k]).map(([k, label]) => {
      const r = sailing.rooms[k];
      return { category: label, name: label + ' stateroom', description: null, capacity: null, sold_out: !!r.soldOut, price: r.soldOut ? null : fare(r.price, r.priceCurrency, included, s.guests), images: [] };
    }) : [],
    taxes_fees: money(Object.values(sailing?.rooms || {}).find(r => r?.taxesAndFees)?.taxesAndFees, s.currency, 'per_person'),
    sailings: (it.sailings || []).map(x => ({ start_date: isoDate(x.departureDate), end_date: isoDate(x.arrivalDate), from_price: fare(x.lowestPrice, s.currency, included, s.guests) })),
    days: sameDay ? (lead.schedule || []).filter(d => !/^ship meetups$/i.test(d.port)).map(d => ({ day: d.day, date: isoDate(d.date), place: strip(d.port), arrive: clock(String(d.arrive || '').split('T')[1]), depart: clock(String(d.depart || '').split('T')[1]) })) : [],
    excursions: [], excursion_ports: []
  };
  const home = strip(it.departurePortName).split(',')[0];
  const ports = (lead?.schedule || []).filter(d => d.port && d.port !== home && !/at sea|meetup/i.test(d.port)).filter((d, i, all) => all.findIndex(x => x.port === d.port) === i).slice(0, 8);
  const lists = await Promise.all(ports.map(d => get(CARNIVAL + '/shop/plp/search/' + portSlug(d.port) + '?rootCategoryCode=shoreex').catch(() => null)));
  lists.forEach((list, i) => {
    const page = list?.productCategorySearchPageData, port = strip(ports[i].port), date = sameDay ? isoDate(ports[i].date) : null;
    if (!page?.results?.length) return;
    out.excursion_ports.push({ port, date, total: page.pagination?.totalNumberOfResults ?? page.results.length, url: CARNIVAL + '/shore-excursions/' + portSlug(port) });
    out.excursions.push(...page.results.map(r => outing(r, port, date)));
  });
  return out;
}

// ---- Royal Caribbean --------------------------------------------------------

const ROYAL_QUERY = 'query cruiseSearch_Cruises($filters:String,$sort:CruiseSearchSort,$pagination:CruiseSearchPagination){cruiseSearch(filters:$filters,sort:$sort,pagination:$pagination){results{cruises{masterSailing{itinerary{name code days{number type ports{arrivalTime departureTime port{name region}}} departurePort{name region} ship{code name}}} sailings{sailDate startDate endDate taxesAndFees{value} taxesAndFeesIncluded stateroomClassPricing{price{value currency{code}} stateroomClass{name}}}}}}}';
export function royalSailing(u) {
  const code = (u.searchParams.get('packageCode') || u.pathname.match(/-([A-Z]{2}\d{2}[A-Z0-9]{3,5})(?:-\d+)?\/?$/)?.[1] || '').toUpperCase();
  return /^[A-Z]{2}\d{2}[A-Z0-9]{3,5}$/.test(code) ? { code, date: isoDate(u.searchParams.get('sailDate')) } : null;
}
async function royal(u, get) {
  const s = royalSailing(u);
  if (!s) return null;
  const filters = 'ship:' + s.code.slice(0, 2) + (s.date ? '|startDate:' + s.date + '~' + s.date : '');
  const data = await get('https://www.royalcaribbean.com/cruises/graph', { operationName: 'cruiseSearch_Cruises', variables: { filters, sort: { by: 'RECOMMENDED' }, pagination: { count: 50, skip: 0 } }, query: ROYAL_QUERY });
  const cruise = data?.data?.cruiseSearch?.results?.cruises?.find(c => c.masterSailing?.itinerary?.code === s.code);
  if (!cruise) return null;
  const it = cruise.masterSailing.itinerary, sailing = s.date && cruise.sailings?.find(x => isoDate(x.sailDate) === s.date);
  const price = (x, p) => fare(p?.value, p?.currency?.code, x.taxesAndFeesIncluded === true, 2);
  const label = n => /ocean ?view/i.test(n) ? 'Oceanview' : n;
  return {
    name: strip(it.name), ship: strip(it.ship?.name), departure_port: [it.departurePort?.name, it.departurePort?.region].filter(Boolean).join(', ') || null,
    start_date: sailing ? isoDate(sailing.startDate) : null, end_date: sailing ? isoDate(sailing.endDate) : null,
    rooms: sailing ? (sailing.stateroomClassPricing || []).filter(r => r.stateroomClass?.name).map(r => ({ category: label(r.stateroomClass.name), name: label(r.stateroomClass.name) + ' stateroom', description: null, capacity: null, sold_out: !r.price?.value, price: price(sailing, r.price), images: [] })) : [],
    taxes_fees: money(sailing?.taxesAndFees?.value, 'USD', 'per_person'),
    sailings: (cruise.sailings || []).map(x => ({ start_date: isoDate(x.startDate), end_date: isoDate(x.endDate), from_price: (x.stateroomClassPricing || []).map(r => price(x, r.price)).filter(Boolean).sort((a, b) => a.amount_cents - b.amount_cents)[0] || null })),
    days: (it.days || []).flatMap(d => (d.ports || []).slice(0, 1).map(p => ({ day: d.number, date: null, place: d.type === 'CRUISING' ? 'Day at sea' : [p.port?.name, p.port?.region].filter(Boolean).join(', '), arrive: clock(p.arrivalTime), depart: clock(p.departureTime) }))),
    excursions: [], excursion_ports: []
  };
}

/** Pages a site's robots.txt asks automated readers to leave alone. The link's own text can still be used. */
export const offLimits = u => /(^|\.)royalcaribbean\.com$/i.test(u.hostname) && /^\/(?:[a-z]{3}\/[a-z]{2}\/)?(?:booking|room-selection|mycruises|favorites|watchlist|flights)(?:\/|$)/i.test(u.pathname);

/** @param get (url, jsonBody?) => parsed JSON; rejects on refusal */
export async function readCruiseLine(u, get) {
  try {
    if (/(^|\.)carnival\.com$/i.test(u.hostname)) return await carnival(u, get);
    if (/(^|\.)royalcaribbean\.com$/i.test(u.hostname)) return await royal(u, get);
  } catch { /* fares are extra: the page itself is still read */ }
  return null;
}
