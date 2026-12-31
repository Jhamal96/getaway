// Fares, sailing dates and excursions that cruise lines load after their page opens.
// These are the lines' own public, signed-out data addresses, on the same site as the pasted link.
import { money, isoDate, clock, readLink, norwegianCode } from './trip-plan.js';

const strip = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** A description with its paragraphs and lists kept as plain text. */
export const lines = html => String(html || '').replace(/\s+/g, ' ').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<br\s*\/?>|<\/(?:p|div|ul|ol|h[1-6])>/gi, '\n')
  .split('\n').map(strip).join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n+(?=- )/g, '\n').replace(/^- ?$/gm, '').trim();
const short = (s, n) => s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + '…' : s;
const fare = (value, currency, included, occupancy) => { const p = money(value, currency, 'per_person'); return p && { ...p, occupancy, taxes_included: included }; };

// ---- Carnival ---------------------------------------------------------------

export function carnivalSailing(u) {
  const m = u.pathname.match(/^\/itinerary\/[^/]+\/[^/]+\/[a-z0-9-]+\/(\d+)-days\/([a-z0-9]+)/i);
  const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]));
  const code = (m?.[2] || q.itincode || q.itinerarycode || '').toUpperCase(), days = m?.[1] || q.durdays;
  if (!/^[A-Z0-9]{2,5}$/.test(code) || !/^\d{1,2}$/.test(days || '')) return null;
  const port = (q.itinportcode || q.embkcode || '').toUpperCase(), guests = Number(q.numguests);
  const flag = (...names) => names.some(n => /^y/i.test(q[n] || ''));
  return { military: flag('military', 'ismilitary'), senior: flag('senior', 'isover55'), pastGuest: flag('pastguest', 'ispastguest'), code, days, port: /^[A-Z]{3}$/.test(port) ? port : '', date: isoDate(q.saildate), guests: guests > 0 && guests <= 8 ? guests : 2, currency: /^[A-Z]{3}$/.test(q.currency || '') ? q.currency : 'USD' };
}
const CARNIVAL = 'https://www.carnival.com';
export const portSlug = name => strip(name).toLowerCase().replace(/[™®]/g, '').replace(/^relaxaway,?\s*/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function outing(r, port, date) {
  const x = r.shoreExData || {}, unit = { H: 'hours', M: 'minutes', D: 'days' }[x.durationType];
  const image = r.images?.find(g => /^\/shop\/medias\//.test(g?.url || ''));
  return {
    name: strip(r.name), port, date, duration: x.durationAmount && unit ? x.durationAmount + ' ' + (x.durationAmount === 1 ? unit.slice(0, -1) : unit) : null,
    description: short(strip(r.summary || r.description), 220) || null, details: lines(r.description) || null, activity_level: x.activityLevel?.name || null,
    // Carnival labels these "Starting at" and lists an adult and a child price, so they are per person.
    price: money(r.price?.value, r.price?.currencyIso, 'per_person'), child_price: money(x.childBasePriceData?.value, x.childBasePriceData?.currencyIso, 'per_person'),
    images: image ? [CARNIVAL + image.url] : [], url: /^\/shore-excursions\//.test(r.url || '') ? CARNIVAL + r.url : null
  };
}
// Carnival lists 24 per page and only honors `page` when a query is sent. Its default order
// shuffles between requests, which loses items across pages; highest rated first holds still. Repeats are dropped all the same.
export async function carnivalOutings(slug, get) {
  const page = n => get(CARNIVAL + '/shop/plp/search/' + slug + '?rootCategoryCode=shoreex&q=%3Arating-desc&page=' + n).then(d => d?.productCategorySearchPageData);
  const first = await page(0);
  if (!first?.results?.length) return null;
  const more = Math.min(first.pagination?.numberOfPages || 1, 8) - 1;
  const rest = await Promise.all(Array.from({ length: Math.max(more, 0) }, (_, i) => page(i + 1).catch(() => null)));
  const results = [first, ...rest].flatMap(p => p?.results || []).filter((r, i, all) => !r.url || all.findIndex(x => x.url === r.url) === i);
  return { results, total: first.pagination?.totalNumberOfResults ?? results.length };
}
// A pasted excursion link: one port's list, or one outing from it.
async function carnivalPort(slug, item, get) {
  const page = await carnivalOutings(slug, get);
  if (!page) return null;
  const port = strip(page.results[0].shoreExData?.portData?.name) || null;
  const all = page.results.map(r => outing(r, port, null)), one = item && all.find(x => x.url?.endsWith('/' + item));
  if (item && !one) return null;
  return { name: one ? one.name : port + ' excursions', place: port, price: one?.price || null, excursions: one ? [one] : all, excursion_ports: [{ port, date: null, total: page.total, url: CARNIVAL + '/shore-excursions/' + slug }], rooms: [], days: [], sailings: [] };
}

const METAS = { interior: ['Interior', 'IS'], oceanview: ['Oceanview', 'OS'], balcony: ['Balcony', 'OB'], suite: ['Suite', 'SU'] };
const CATEGORY = { IS: 'Interior', UL: 'Interior', OS: 'Oceanview', OB: 'Balcony', SU: 'Suite' };
const picture = src => /^\/-\/media\//.test(src || '') ? [CARNIVAL + src] : [];
const items = html => [...String(html || '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m => strip(m[1])).filter(Boolean).slice(0, 16);

// The price list Carnival's booking page shows signed-out visitors after "Continue". It only asks for prices: no room is chosen or held.
function carnivalPrices(s, sailing, ship, meta, get) {
  return get(CARNIVAL + '/booking-api/api/v1.0/book', {
    sailingId: Number(sailing.sailingId), sailDate: s.date, durationDays: Number(s.days), shipCode: ship, currencyCode: s.currency, currentCabinIndex: 0, sortMetasByAscPrice: false,
    cabins: [{ qualifiers: { numberOfGuests: s.guests, countryOfResidency: 'US', isMilitary: s.military, isSenior: s.senior, isPastGuest: s.pastGuest }, metaCode: meta }]
  }).catch(e => e?.status === 409 ? { none_left: meta } : null);
}
/** Every named room on the ship, with this sailing's price where Carnival offers it. */
export function carnivalRooms(ship, lists, soldOut, s) {
  const rooms = [], code = t => t.code.slice(2);
  for (const list of lists.filter(Boolean)) {
    const cabin = list.cabins?.[0], tax = list.taxesAndFeesPerPerson, currency = list.sailingCurrency || s.currency;
    for (const t of cabin?.options?.stateroomTypes || []) {
      if (!CATEGORY[code(t).slice(0, 2)] || !(t.price > 0) || rooms.some(r => r.code === t.code)) continue;
      const cents = v => Number.isFinite(v) && v > 0 ? Math.round(v * 100) : null, detail = t.rate?.priceDetails, guests = detail?.guestPrices || [];
      const each = Array.isArray(t.guestsPrices) && Number.isFinite(tax) ? t.guestsPrices.map(p => Math.round((p + tax) * 100)) : [];
      // Taxes are inside the advertised price only when fare plus taxes adds up to the room's total.
      const total = Math.round(t.selfServiceDisplayPrice * 100), adds = each.length === s.guests && Math.abs(each.reduce((a, b) => a + b, 0) - total) <= s.guests;
      rooms.push({
        code: t.code, category: CATEGORY[code(t).slice(0, 2)], name: t.isGtee ? CATEGORY[code(t).slice(0, 2)] + ' stateroom' : strip(t.name), description: strip(t.description) || null, sold_out: false, available: true, assigned: !!t.isGtee,
        price: fare(t.price, currency, adds ? true : null, s.guests), total: total > 0 ? { amount_cents: total, currency, guests: s.guests } : null, guest_fares: adds ? each : null,
        // Fare plus taxes_fees is what each guest pays. cruise_fees is the part of that fare Carnival lists as required cruise fees and expenses; gratuity and insurance are optional extras Carnival prices for this room.
        guest_costs: adds ? each.map((sum, i) => ({ fare: sum - Math.round(tax * 100), taxes_fees: Math.round(tax * 100), gratuity: cents(guests[i]?.gratuity), insurance: cents(guests[i]?.insurance), ...(cents(guests[i]?.cruiseFeesAndExpenses) && { cruise_fees: cents(guests[i].cruiseFeesAndExpenses) }) })) : null,
        gratuities: money(guests[0]?.gratuity, currency, 'per_person'), insurance: money(guests[0]?.insurance, currency, 'per_person'),
        deposit: detail?.deposit > 0 ? { ...money(detail.deposit, currency, 'total'), occupancy: s.guests } : null, images: picture(t.image?.src)
      });
    }
  }
  const priced = new Set(rooms.map(r => r.category));
  for (const t of ship?.StateroomTypes || []) {
    const id = String(t.StateRoomTypeCode || ''), category = CATEGORY[id.slice(2, 4)], name = strip(t.StateRoomTitle);
    if (!category || !name) continue;
    let room = rooms.find(r => r.code === id);
    if (!room) rooms.push(room = { code: id, category, name, description: null, sold_out: soldOut.has(category) ? true : null, available: soldOut.has(category) || priced.has(category) ? false : null, assigned: false, price: null, images: [] });
    room.description = short(strip(t.StateRoomDescription), 500) || room.description;
    room.amenities = items(t.StateRoomDescription2);
    room.images = [...new Set([...(t.StateRoomImages || []).flatMap(x => picture(x?.Src)), ...room.images])].slice(0, 6);
  }
  return rooms;
}

async function carnival(u, get) {
  const outingLink = u.pathname.match(/^\/shore-excursions\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?\/?$/i);
  if (outingLink) return carnivalPort(outingLink[1].toLowerCase(), outingLink[2]?.toLowerCase(), get);
  const s = carnivalSailing(u);
  if (!s) return null;
  const yes = { ...(s.military && { isMilitary: 'Y' }), ...(s.senior && { isSenior: 'Y' }), ...(s.pastGuest && { isPastGuest: 'Y' }) };
  const query = new URLSearchParams({ ...yes, currency: s.currency, durationDays: s.days, embarkPortCode: s.port, itineraryCode: s.code, numberOfGuests: String(s.guests) });
  if (s.date) query.set('sailDate', s.date.slice(5, 7) + s.date.slice(8) + s.date.slice(0, 4));
  const data = await get(CARNIVAL + '/cruisesearch/api/search/itinerary?' + query);
  const it = data?.itineraries?.find(x => x.code === s.code);
  if (!it) return null;
  // Unknown from this answer alone. The room price list below settles it by adding fare and taxes up.
  const included = null;
  const sailing = s.date && it.sailings?.find(x => isoDate(x.departureDate) === s.date);
  const lead = it.leadSailing, sameDay = s.date && isoDate(lead?.departureDate) === s.date;
  const out = {
    name: strip(it.itineraryTitle), ship: strip(it.shipName), departure_port: strip(it.departurePortName),
    start_date: sailing ? isoDate(sailing.departureDate) : null, end_date: sailing ? isoDate(sailing.arrivalDate) : null,
    rooms: sailing ? Object.entries(METAS).filter(([k]) => sailing.rooms?.[k]).map(([k, [label]]) => {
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
  const code = /^[A-Z]{2}$/.test(it.shipCode || '') ? it.shipCode : null, open = Object.entries(METAS).filter(([k]) => sailing?.rooms?.[k] && !sailing.rooms[k].soldOut);
  const [ship, prices, lists] = await Promise.all([
    code ? get(CARNIVAL + '/coreapi/domaincontent/Ship?shipCode=' + code + '&lang=en').catch(() => null) : null,
    Promise.all(code && /^\d+$/.test(sailing?.sailingId || '') ? open.map(([, [, meta]]) => carnivalPrices(s, sailing, code, meta, get)) : []),
    Promise.all(ports.map(d => carnivalOutings(portSlug(d.port), get).catch(() => null)))
  ]);
  // The booking step answers 409 when a room type has nothing left for this many guests, even if the search still shows a fare.
  for (const r of out.rooms) if (prices.some(p => p?.none_left === METAS[r.category.toLowerCase()][1])) Object.assign(r, { sold_out: true, price: null });
  const named = carnivalRooms(ship, prices, new Set(out.rooms.filter(r => r.sold_out).map(r => r.category)), s);
  for (const r of out.rooms) {
    const meta = ship?.Metas?.find(m => m.MetaCode === Object.values(METAS).find(([label]) => label === r.category)[1]);
    const exact = named.find(x => x.assigned && x.category === r.category);
    r.available = !r.sold_out;
    if (exact) Object.assign(r, exact);
    // Some types have no "room will be assigned" offer; their lowest fare is the cheapest named room's (the search rounds it to a dollar).
    const cheapest = !exact && r.price && named.find(x => x.category === r.category && x.price && Math.abs(x.price.amount_cents - r.price.amount_cents) < 100);
    if (cheapest) for (const f of ['price', 'total', 'guest_fares', 'guest_costs', 'gratuities', 'insurance', 'deposit']) r[f] = cheapest[f];
    r.description = strip(meta?.LongDescription) || r.description;
    // "NC-4" in a cabin group's name is how many that cabin holds; its bed list matches. This is the most any room of the type holds.
    r.capacity = Math.max(0, ...(meta?.CabinGroups || []).map(g => Number(g.Name?.match(/\bNC-(\d)\b/)?.[1]) || 0)) || null;
    if (!r.images.length) r.images = picture(meta?.LargeImage);
  }
  out.rooms.push(...named.filter(x => !out.rooms.some(r => r.name === x.name)));
  out.has_ship_rooms = !!ship?.StateroomTypes?.length;
  const quote = prices.find(p => p?.cabins), cabin = quote?.cabins?.[0];
  out.taxes_fees ||= money(quote?.taxesAndFeesPerPerson, quote?.sailingCurrency, 'per_person');
  if (cabin?.paymentAndDeposit?.deposit) out.deposit = { ...money(cabin.paymentAndDeposit.deposit, quote.sailingCurrency, 'total'), occupancy: s.guests };
  out.final_payment_date = isoDate(cabin?.paymentAndDeposit?.finalPaymentDate);
  lists.forEach((page, i) => {
    const port = strip(ports[i].port), date = sameDay ? isoDate(ports[i].date) : null;
    if (!page) return;
    out.excursion_ports.push({ port, date, total: page.total, url: CARNIVAL + '/shore-excursions/' + portSlug(port) });
    out.excursions.push(...page.results.map(r => outing(r, port, date)));
  });
  return out;
}

// ---- Royal Caribbean and Celebrity, one company and one data address --------------------------------------------------------

const ROYAL_QUERY = 'query cruiseSearch_Cruises($filters:String,$sort:CruiseSearchSort,$pagination:CruiseSearchPagination){cruiseSearch(filters:$filters,sort:$sort,pagination:$pagination){results{cruises{id productViewLink masterSailing{itinerary{name code days{number type ports{arrivalTime departureTime port{name region}}} departurePort{name region} ship{code name}}} sailings{itinerary{code} sailDate startDate endDate taxesAndFees{value} taxesAndFeesIncluded stateroomClassPricing{price{value currency{code}} stateroomClass{name content{amenities maxCapacity media{images{path}}}}}}}}}}';
const SAILING_CODE = /^[A-Z]{2}\d{1,2}[A-Z0-9]{3,6}$/;
/** What a link says about its sailing. Package and path codes can disagree, so all of them are kept, along with the date and ship. */
export function royalSailing(u) {
  const q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v]));
  const codes = [...new Set([q.packagecode, u.pathname.match(/-([A-Z]{2}\d{1,2}[A-Z0-9]{3,6})(?:-\d+)?\/?$/i)?.[1]].map(x => (x || '').toUpperCase()).filter(x => SAILING_CODE.test(x)))];
  const group = /^[A-Z]{2}\d{2}[A-Z]{3}-\d+$/i.test(q.groupid || '') ? q.groupid.toUpperCase() : null, date = isoDate(q.saildate || q.startdate);
  const ship = (/^[A-Z]{2}$/i.test(q.shipcode || '') ? q.shipcode : (codes[0] || group || '').slice(0, 2)).toUpperCase();
  return ship && (codes.length || group || date) ? { codes, ship, group, date, nights: Number(u.pathname.match(/\/(\d{1,2})-night/i)?.[1]) || null } : null;
}
// Royal Caribbean and Norwegian publish one daily gratuity for suites and one for every other room.
const pageText = html => strip(String(html).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' '));
export function dailyGratuity(html, line) {
  const t = pageText(html), usd = '\\$\\s?(\\d{1,3}(?:\\.\\d{2})?) USD ';
  const [suite, other] = line === 'royal'
    ? [new RegExp(usd + 'per guest, per day will be applied to guests sailing on any suite'), new RegExp(usd + 'per guest, per day will be applied to guests sailing on all other')]
    : [new RegExp(usd + 'per person per day for The Haven and Suites'), new RegExp(usd + 'per person per day for Club Balcony Suite and below')];
  const [a, b] = [t.match(suite), t.match(other)];
  return a && b ? { suite: +a[1], other: +b[1] } : null;
}
const addGratuity = (rooms, rates, nights) => { if (rates && nights > 0) for (const r of rooms) r.gratuities = money((r.category === 'Suite' && !/club balcony/i.test(r.name) ? rates.suite : rates.other) * nights, 'USD', 'per_person'); };

const nightsOf = x => Math.round((Date.parse(isoDate(x.endDate)) - Date.parse(isoDate(x.startDate))) / 864e5);
async function royal(u, get, getHtml, brand = { host: 'https://www.royalcaribbean.com' }) {
  const s = royalSailing(u);
  if (!s) return null;
  const tips = brand.headers ? null : Promise.resolve(getHtml?.('https://www.royalcaribbean.com/faq/questions/onboard-service-gratuity-expense')).then(h => h && dailyGratuity(h, 'royal')).catch(() => null);
  const search = async filters => (await get(brand.host + '/cruises/graph', { operationName: 'cruiseSearch_Cruises', variables: { filters, sort: { by: 'RECOMMENDED' }, pagination: { count: 50, skip: 0 } }, query: ROYAL_QUERY }, brand.headers))?.data?.cruiseSearch?.results?.cruises || [];
  const codeOf = (c, x) => x.itinerary?.code || c.masterSailing?.itinerary?.code;
  let cruise = null, sailing = null;
  if (s.date) {
    // A ship can sell one departure as two lengths, so the link's code, group or nights decide between them.
    const found = (await search('ship:' + s.ship + '|startDate:' + s.date + '~' + s.date)).map(c => ({ c, x: c.sailings?.find(x => isoDate(x.sailDate) === s.date) })).filter(f => f.x && f.c.masterSailing?.itinerary);
    const hit = found.find(f => s.codes.includes(codeOf(f.c, f.x))) || found.find(f => s.group && f.c.id === s.group) || found.find(f => s.nights && nightsOf(f.x) === s.nights) || (found.length === 1 && !s.nights ? found[0] : null);
    if (hit) ({ c: cruise, x: sailing } = hit);
  }
  if (!cruise) for (const code of s.codes) {
    // Sailings of one route share a group that goes by a single code, so this link's own code may only appear on its sailings.
    cruise = (await search('packageCode:' + code)).find(c => c.masterSailing?.itinerary && (c.masterSailing.itinerary.code === code || c.sailings?.some(x => x.itinerary?.code === code)));
    if (cruise) break;
  }
  if (!cruise) return null;
  let it = cruise.masterSailing.itinerary, all = cruise.sailings || [], own = all.filter(x => s.codes.includes(codeOf(cruise, x))), dates = own.length ? own : all;
  if (!sailing && !s.date && dates.length === 1) sailing = dates[0];
  const price = (x, p) => fare(p?.value, p?.currency?.code, x.taxesAndFeesIncluded === true, 2);
  const label = n => /ocean ?view/i.test(n) ? 'Oceanview' : /^inside/i.test(n) ? 'Interior' : n;
  const type = n => ({ Interior: 1, Oceanview: 1, Balcony: 1, Suite: 1 })[label(n)] ? label(n) : /suite|retreat/i.test(n) ? 'Suite' : /balcony|veranda|concierge|aqua/i.test(n) ? 'Balcony' : 'Themed';
  const about = c => {
    const all = [c?.amenities].flat().filter(x => typeof x === 'string').map(strip).filter(Boolean);
    return { capacity: Number(c?.maxCapacity) > 0 ? Number(c.maxCapacity) : null, size_sqft: sqft(all.join(' ')), amenities: all.slice(0, 16), images: (c?.media?.images || []).map(x => x?.path).filter(x => /^\/content\/dam\//.test(x || '')).map(x => brand.host + x).slice(0, 6) };
  };
  // The group's ports belong to one code; another code may call elsewhere, so ask for one of this link's own sailings.
  if (!sailing && dates[0] && s.codes.length && !s.codes.includes(it.code)) {
    const twin = (await search('ship:' + it.ship?.code + '|startDate:' + isoDate(dates[0].sailDate) + '~' + isoDate(dates[0].sailDate)).catch(() => [])).find(c => s.codes.includes(c.masterSailing?.itinerary?.code));
    if (twin) it = twin.masterSailing.itinerary;
  }
  // Without a date the room types still show, but no price: fares belong to one sailing.
  const shown = sailing || dates[0], slug = /^itinerary\/[\w-]+-[A-Z0-9]+(?=\?|$)/.exec(cruise.productViewLink || '')?.[0] || 'itinerary/cruise-x';
  const out = {
    name: strip(it.name), ship: strip(it.ship?.name), departure_port: [it.departurePort?.name, it.departurePort?.region].filter(Boolean).join(', ') || null,
    start_date: sailing ? isoDate(sailing.startDate) : null, end_date: sailing ? isoDate(sailing.endDate) : null,
    rooms: (shown?.stateroomClassPricing || []).filter(r => r.stateroomClass?.name).map(r => ({ category: type(r.stateroomClass.name), name: label(r.stateroomClass.name) + (type(r.stateroomClass.name) === label(r.stateroomClass.name) ? ' stateroom' : ''), description: null, sold_out: sailing ? !r.price?.value : null, available: sailing ? !!r.price?.value : null, price: sailing ? price(sailing, r.price) : null, ...about(r.stateroomClass.content) })),
    taxes_fees: money(sailing?.taxesAndFees?.value, 'USD', 'per_person'),
    sailings: dates.map(x => ({ start_date: isoDate(x.startDate), end_date: isoDate(x.endDate), from_price: (x.stateroomClassPricing || []).map(r => price(x, r.price)).filter(Boolean).sort((a, b) => a.amount_cents - b.amount_cents)[0] || null, url: brand.host + '/' + slug.replace(/-[^-]*$/, '-') + codeOf(cruise, x) + '?sailDate=' + isoDate(x.sailDate) + '&packageCode=' + codeOf(cruise, x) + '&groupId=' + cruise.id })),
    days: (!s.codes.length || s.codes.includes(it.code) || sailing && codeOf(cruise, sailing) === it.code ? it.days || [] : []).flatMap(d => (d.ports || []).slice(0, 1).map(p => ({ day: d.number, date: null, place: d.type === 'CRUISING' ? 'Day at sea' : [p.port?.name, p.port?.region].filter(Boolean).join(', '), arrive: clock(p.arrivalTime), depart: clock(p.departureTime) }))),
    excursions: [], excursion_ports: []
  };
  if (sailing) addGratuity(out.rooms, await tips, nightsOf(sailing));
  return out;
}
// Without these the shared address answers with Royal Caribbean's ships.
const CELEBRITY = { host: 'https://www.celebritycruises.com', headers: { brand: 'C', country: 'USA', language: 'en', currency: 'USD', office: 'MIA' } };

/** "156 - 285 sq. ft." → {min, max} */
export function sqft(s) {
  const m = String(s || '').replace(/(\d),(\d{3})/g, '$1$2').match(/(\d{2,5})(?:\s*(?:-|–|to)\s*(\d{2,5}))?\s*\*?\s*sq(?:uare|\.)?\s*(?:ft|feet)/i);
  return m ? { min: +m[1], max: +(m[2] || m[1]) } : null;
}

// ---- Norwegian --------------------------------------------------------------

// Dates, fares and ports come from the public data behind Norwegian's cruise search. Its vacation builder is off limits (robots.txt), so
// fares are per room type; each ship's stateroom page adds the named rooms with their sizes.
export function norwegianRooms(html) {
  const tabs = [['Suite', /haven|suite/i], ['Balcony', /balcony/i], ['Oceanview', /ocean ?view/i], ['Studio', /studio/i], ['Interior', /inside|interior/i]], out = [];
  for (const block of String(html).split(/<div\b[^>]*class="[^"]*statelist__title/).slice(1).map((x, i, all) => ({ x, before: i ? all[i - 1] : String(html).split('statelist__title')[0] }))) {
    const name = strip(block.x.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]);
    if (!name || out.some(r => r.name === name)) continue;
    const labels = [...block.x.matchAll(/<div\b[^>]*legend__label[^>]*>\s*<p>([\s\S]*?)<\/p>/gi)].map(m => strip(m[1])), find = re => labels.map(l => l.match(re)).find(Boolean);
    const decks = find(/^Decks?\s+(.+)$/i)?.[1], photos = block.before.slice(block.before.lastIndexOf('statelist__images') > 0 ? block.before.lastIndexOf('statelist__images') : Math.max(0, block.before.length - 9000));
    out.push({
      code: find(/^Categor(?:y|ies)\s+(.+)$/i)?.[1] || null, category: tabs.find(([, re]) => re.test(name))?.[0] || 'Themed', name, description: short(strip(block.x.match(/statelist__description[^>]*>([\s\S]*?)<\/div>/i)?.[1]), 500) || null,
      capacity: Number(find(/(\d+)\s+Guests?/i)?.[1]) || null, size_sqft: sqft(labels.join(' | ')), decks: decks || null, location: find(/^(.+?)\s+Location$/i)?.[1] || null, amenities: [],
      sold_out: null, available: null, price: null, images: [...new Set([...photos.matchAll(/src="(\/adobe\/dynamicmedia\/deliver\/[^"]+)"/g)].map(m => 'https://www.ncl.com' + m[1].replace(/&amp;/g, '&')))].slice(0, 6)
    });
  }
  return out;
}
const NCL = 'https://www.ncl.com';
const NCL_TYPES = { STUDIO: ['Studio', 'Studio', /studio/i], INSIDE: ['Interior', 'Interior stateroom', /^(?!.*studio).*(?:inside|interior)/i], OCEANVIEW: ['Oceanview', 'Oceanview stateroom', /ocean ?view/i], BALCONY: ['Balcony', 'Balcony stateroom', /^(?!.*suite).*balcony/i], MINISUITE: ['Suite', 'Club Balcony Suite', /club balcony/i], SUITE: ['Suite', 'Suite stateroom', /^(?!.*(?:haven|club balcony)).*suite/i], HAVEN: ['Suite', 'The Haven', /haven/i] };
function norwegianFares(pricing, named, guests, currency) {
  return (pricing || []).filter(p => NCL_TYPES[p.code]).map(p => {
    const [category, name, like] = NCL_TYPES[p.code], twins = named.filter(r => like.test(r.name)), sizes = twins.map(r => r.size_sqft).filter(Boolean), solo = /solo/i.test(p.statusText || '');
    // Norwegian says taxes, fees and port expenses come on top of the fares it shows.
    const price = fare(p.combinedPrice, currency, false, guests);
    return { code: null, category, name, description: solo && !price ? 'Offered to one guest traveling alone.' : null, capacity: Math.max(0, ...twins.map(r => r.capacity || 0)) || null, size_sqft: sizes.length ? { min: Math.min(...sizes.map(x => x.min)), max: Math.max(...sizes.map(x => x.max)) } : null, decks: null, location: null, amenities: [], sold_out: price || solo ? false : /sold/i.test(p.statusText || '') || null, available: !!price, price, images: [...new Set(twins.flatMap(r => r.images.slice(0, 2)))].slice(0, 6) };
  });
}
const nclPhoto = x => /^\/content\/dam\/.+\.(?:jpe?g|png|webp)$/i.test(x?.path || '') ? [NCL + encodeURI(x.path)] : [];
function norwegianDays(events, dated) {
  const days = new Map();
  for (const e of events || []) {
    if (!(e.cruisingDay > 0) || !e.title && !/sea/i.test(e.event || '')) continue;
    const at = clock(String(e.date || '').split('T')[1]), sea = /sea|cruising/i.test(e.event || '') || /\bat sea\b/i.test(e.title || '');
    const d = days.get(e.cruisingDay) || { day: e.cruisingDay, date: dated ? isoDate(e.date) : null, place: sea ? 'Day at sea' : strip(e.title), arrive: null, depart: null, images: (e.images || []).flatMap(nclPhoto).slice(0, 4) };
    if (e.event === 'ARRIVAL') d.arrive ||= at;
    if (e.event === 'DEPARTURE') d.depart = at;
    days.set(e.cruisingDay, d);
  }
  return [...days.values()].sort((a, b) => a.day - b.day);
}
/** One port's list on Norwegian's shore excursion pages. */
export function norwegianOutings(html, date) {
  const list = String(html).slice(String(html).indexOf('id="searchResults"')), grab = (x, re) => strip(x.match(re)?.[1]);
  const items = list.split(/<article\b[^>]*>/).slice(1).map(x => {
    const path = x.match(/href="(\/shore-excursions\/[A-Z]{3}_[^"?]+?)\s*\?/)?.[1], name = grab(x, /<h2>([\s\S]*?)<\/h2>/), full = lines((x.match(/<span class="data-content">([\s\S]*?)<a class="lesstext"/)?.[1] || '').replace(/<!--[\s\S]*?-->/g, ''));
    const intro = strip((x.match(/<div class="description visible-phones">([\s\S]*?)<span class="expanded">/)?.[1] || '').replace(/<!--[\s\S]*?-->/g, ''));
    const cost = who => money(x.match(new RegExp(who + ' from:\\s*<strong>\\s*<sup>\\$</sup>\\s*([\\d,.]+) USD'))?.[1], 'USD', 'per_person'), level = x.match(/\blevel-(\d)\b/)?.[1], photo = x.match(/<img src="(\/sites\/default\/files\/[^"]+)"/)?.[1];
    return path && name ? { name, port: grab(x, /<h3>([\s\S]*?)<\/h3>/), date, duration: grab(x, /<p class="[^"]*\bduration">\s*Duration\s*([^<]+)</) || null, description: short(intro || full, 220) || null, details: [intro, full].filter(Boolean).join('\n\n') || null, activity_level: level ? 'Level ' + level : null, price: cost('Adult'), child_price: cost('Child'), images: photo ? [NCL + encodeURI(photo)] : [], url: NCL + path } : null;
  }).filter((x, i, all) => x && all.findIndex(y => y?.url === x.url) === i);
  return { items, total: Number(String(html).match(/"nAggregateRecords":(\d+)/)?.[1]) || items.length };
}
async function norwegianExcursions(events, dated, getHtml) {
  const stops = (events || []).filter((e, i, all) => /^[A-Z]{3}$/.test(e.portCode || '') && all.findIndex(x => x.portCode === e.portCode) === i).slice(0, 12), out = { excursions: [], excursion_ports: [] };
  const lists = await Promise.all(stops.map(async e => {
    // The largest ports have a few dozen, so one page holds them all.
    const date = dated ? isoDate(e.date) : null, html = await getHtml(NCL + '/shore-excursions/search?port=' + e.portCode + '&perPage=150').catch(() => null), list = html && norwegianOutings(html, date);
    // A page that ignored the port would list the whole world.
    if (!list?.items.length || !list.items.every(x => x.url.includes('/' + e.portCode + '_'))) return null;
    return { ...list, port: strip(e.title), date, url: NCL + '/shore-excursions/search?port=' + e.portCode };
  }));
  for (const l of lists.filter(Boolean)) { out.excursion_ports.push({ port: l.port, date: l.date, total: l.total, url: l.url }); out.excursions.push(...l.items); }
  return out;
}
const nclLink = (code, x) => NCL + '/cruises/' + code + (x ? '?sailDate=' + x.date + '&packageId=' + x.id : '');
// A search page, or a sailing Norwegian no longer sells: list what the search finds so the organizer can pick one.
async function norwegianSearch(query, get) {
  const found = await get(NCL + '/api/v2/vacations/search?' + query + '&limit=12&offset=0').catch(() => null);
  return (found?.itineraries || []).filter(x => x.bundleType === 'cruise' && x.code).map(x => ({ code: x.code, name: strip(x.title), ship: strip(x.ship?.title), nights: x.duration?.days || null, departure_port: strip(x.embarkationPort?.title) || null, from_price: fare(x.combinedPrice, x.currencyCode, false, 2), url: nclLink(x.code) }));
}
async function norwegian(u, get, getHtml) {
  const link = readLink(u.href), q = Object.fromEntries([...u.searchParams].map(([k, v]) => [k.toLowerCase(), v])), guests = link.guests > 0 && link.guests <= 8 ? link.guests : 2;
  let code = norwegianCode(u), choices = [], trip = null;
  const load = c => get(NCL + '/api/vacations/search/' + c.full + '?guests=' + guests).catch(() => null);
  if (code) trip = await load(code);
  const query = new URLSearchParams();
  if (code && !trip?.sailings?.length) { query.set('ships', code.ship); query.set('embPorts', code.port); }
  else if (!code && /^\/(?:[a-z]{2}\/[a-z]{2}\/)?(?:vacations|cruises)\/?$/i.test(u.pathname)) for (const k of ['ships', 'embPorts', 'destinations', 'durations', 'dates', 'ports', 'itineraryCodes', 'packageIds']) if (q[k.toLowerCase()]) query.set(k, q[k.toLowerCase()]);
  if (query.size) {
    choices = await norwegianSearch(query, get);
    if (!code && choices.length === 1) { code = { full: choices[0].code }; trip = await load(code); choices = []; }
  }
  const ship = strip(trip?.ship?.title) || link.ship || (choices.length && choices.every(c => c.ship === choices[0].ship) ? choices[0].ship : null);
  const sailings = (trip?.sailings || []).map(x => ({ id: String(x.packageId || ''), sail: String(x.sailId || ''), date: isoDate(x.sailingStartDate || x.vacationStartDate), end: isoDate(x.sailingEndDate || x.vacationEndDate), pricing: x.pricing })).filter(x => x.date).sort((a, b) => a.date < b.date ? -1 : 1);
  const pick = sailings.find(x => q.packageid && x.id === q.packageid) || sailings.find(x => q.sailid && x.sail === q.sailid) || sailings.find(x => link.start_date && x.date === link.start_date) || (sailings.length === 1 && !link.start_date ? sailings[0] : null);
  const nights = trip?.duration?.days || link.nights, shown = pick || sailings[0], currency = trip?.currency?.code || 'USD';
  if (!ship && !choices.length) return null;
  const [html, faq, detail] = await Promise.all([
    ship ? getHtml(NCL + '/cruise-ships/' + ship.toLowerCase().replace(/ /g, '-') + '/staterooms/options').catch(() => '') : '',
    nights ? getHtml(NCL + '/faq/what-is-ncl-onboard-service-charge').catch(() => null) : null,
    shown?.id ? get(NCL + '/api/vacations/events/' + (trip.code || code.full) + '/package/' + shown.id).catch(() => null) : null
  ]);
  const named = norwegianRooms(html), rooms = [...(pick ? norwegianFares(pick.pricing, named, guests, currency) : []), ...named].filter((r, i, all) => all.findIndex(x => x.name.toLowerCase() === r.name.toLowerCase()) === i);
  // Hawaii sailings add a tax to the service charge, so that ship's is left for someone to type in.
  if (faq && !/america/i.test(ship || '')) addGratuity(rooms, dailyGratuity(faq, 'norwegian'), nights);
  if (!rooms.length && !trip && !choices.length) return null;
  const from = x => (x.pricing || []).map(p => fare(p.combinedPrice, currency, false, guests)).filter(Boolean).sort((a, b) => a.amount_cents - b.amount_cents)[0] || null;
  return {
    name: strip(trip?.title?.fullTitle) || (choices.length ? link.name || 'Cruise on ' + (ship || 'Norwegian') : null), ship, departure_port: strip(trip?.embarkationPort?.title) || null, start_date: pick?.date || null, end_date: pick?.end || null, nights, rooms,
    days: norwegianDays(detail?.events, !!pick), images: [detail?.itineraryDetails?.heroImage, detail?.itineraryDetails?.mapImage].flatMap(x => nclPhoto(x)),
    sailings: sailings.map(x => ({ start_date: x.date, end_date: x.end, from_price: from(x), url: nclLink(trip.code || code.full, x) })), choices, ...await norwegianExcursions(detail?.events, !!pick, getHtml), has_ship_rooms: rooms.length > 0
  };
}

/** Pages a site's robots.txt asks automated readers to leave alone. The link's own text can still be used. */
const OFF_LIMITS = [
  ['ncl.com', /^\/(?:[a-z]{2}\/[a-z]{2}\/)?(?:vacation-builder|search|search-results|booking|booking-quote|cruise-quotes|myncl|account-access)(?:[/?]|$)/i],
  ['royalcaribbean.com', /^\/(?:[a-z]{3}\/[a-z]{2}\/)?(?:booking|room-selection|mycruises|favorites|watchlist|flights)(?:\/|$)/i],
  ['celebritycruises.com', /^\/(?:[a-z]{2,3}\/)?(?:[a-z]{2}\/)?(?:itinerary-details|booking|booking-cruise|search|room-selection|flights|account|checkin|modern-luxury)(?:\/|$)/i],
  ['princess.com', /^\/(?:find-a-cruise|learn|campaigns|util|shore-excursions\/(?:cart|checkout|category|product|favorites|pages)|find\/\w+\.do)(?:\/|$)/i]
];
export const offLimits = u => OFF_LIMITS.some(([d, path]) => (u.hostname.toLowerCase() === d || u.hostname.toLowerCase().endsWith('.' + d)) && path.test(u.pathname));

/** @param get (url, jsonBody?, headers?) => parsed JSON; rejects on refusal. getHtml(url) => page text. */
export async function readCruiseLine(u, get, getHtml) {
  try {
    if (/(^|\.)carnival\.com$/i.test(u.hostname)) return await carnival(u, get);
    if (/(^|\.)ncl\.com$/i.test(u.hostname)) return await norwegian(u, get, getHtml);
    if (/(^|\.)royalcaribbean\.com$/i.test(u.hostname)) return await royal(u, get, getHtml);
    if (/(^|\.)celebritycruises\.com$/i.test(u.hostname)) return await royal(u, get, getHtml, CELEBRITY);
  } catch { /* fares are extra: the page itself is still read */ }
  return null;
}
