// The HTML here is hand-written in the shape these sites publish; it is not a copy of a live page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTrip, onRequestPost } from '../functions/api/cruise-preview.js';
import { readLink, isoDate, priceText } from '../functions/lib/trip-plan.js';

const read = (url, html) => readTrip({ url: new URL(url), html }).plan;
const CARNIVAL = 'https://www.carnival.com/itinerary/7-day-eastern-caribbean-cruise/miami/celebration/7-days/cbw?itinportcode=MIA&sailDate=03072027&numGuests=2&currency=USD&roomType=IS';

test('a refused cruise link still gives dates, ship and port', () => {
  const p = read(CARNIVAL, null);
  assert.equal(p.blocked, true);
  assert.equal(p.start_date, '2027-03-07'); assert.equal(p.end_date, '2027-03-14');
  assert.equal(p.cruise.ship, 'Carnival Celebration'); assert.equal(p.cruise.departure_port, 'Miami');
  assert.equal(p.guests, 2); assert.equal(p.price, null);
  assert.deepEqual(p.missing, ['itinerary', 'rooms', 'room_prices', 'excursions']);
});

test('cruise page: days, times, stateroom price; the meetups row is not a day', () => {
  const p = read(CARNIVAL, `<title>Carnival Cruise Line</title><h3>Day 1: Miami</h3><p>Departs at 3:30 PM</p><h3>Day 2: Nassau</h3><p>8:00 AM - 5:00 PM</p><h3>Day 7: Ship Meetups</h3><p>x</p><h3>Day 8: Miami</h3><p>Arrives at 8:00 AM</p>
    <h3>Cove Balcony</h3><p>Sleeps 4 guests. $1,049 per person</p><p>Taxes, fees and port expenses $182.40 per person</p>`);
  assert.deepEqual(p.itinerary.map(d => [d.day, d.date, d.place, d.arrive, d.depart]), [[1, '2027-03-07', 'Miami', null, '15:30'], [2, '2027-03-08', 'Nassau', '08:00', '17:00'], [8, '2027-03-14', 'Miami', '08:00', null]]);
  assert.equal(p.name, '7 Day Eastern Caribbean Cruise'); assert.equal(p.end_time, '08:00');
  const cabin = p.rooms.find(r => r.name === 'Cove Balcony');
  assert.equal(cabin.capacity, 4); assert.deepEqual([cabin.price.amount_cents, cabin.price.basis], [104900, 'per_person']);
  assert.equal(p.cruise.taxes_fees.amount_cents, 18240);
});

test('Royal Caribbean link', () => {
  const l = readLink('https://www.royalcaribbean.com/itinerary/7-night-western-caribbean-from-miami-on-icon-IC07MIA-123?sailDate=2027-03-06');
  assert.equal(l.ship, 'Icon of the Seas'); assert.equal(l.departure_port, 'Miami'); assert.equal(l.nights, 7);
});

test('stay: link dates plus published listing data', () => {
  const p = read('https://www.airbnb.com/rooms/123?check_in=2027-03-07&check_out=2027-03-11&adults=6&children=2', `<title>x</title><script type="application/ld+json">${JSON.stringify({ '@type': 'VacationRental', name: 'Beach house', image: ['https://a.example/1.jpg'], address: { addressLocality: 'Miami Beach', addressRegion: 'FL' }, containsPlace: { occupancy: { value: 8 } } })}</script>`);
  assert.equal(p.kind, 'stay'); assert.equal(p.nights, 4); assert.equal(p.guests, 8); assert.equal(p.capacity, 8);
  assert.equal(p.place, 'Miami Beach, FL'); assert.deepEqual(p.missing, ['price']);
});

test('flight search link gives both legs but no times or price', () => {
  const p = read('https://www.kayak.com/flights/ATL-MIA/2027-03-06/2027-03-14/2adults', null);
  assert.equal(p.kind, 'flight'); assert.equal(p.guests, 2);
  assert.deepEqual(p.flight.legs.map(l => [l.from, l.to, l.date]), [['ATL', 'MIA', '2027-03-06'], ['MIA', 'ATL', '2027-03-14']]);
  assert.deepEqual(p.missing, ['airline', 'flight_times', 'price']);
});

test('excursion list', () => {
  const p = read('https://www.carnival.com/shore-excursions/nassau', '<title>Nassau</title><h3>Reef snorkel</h3><p>3.5 hours</p><p>$69.99 per person</p><h3>About Nassau</h3><p>History</p>');
  assert.equal(p.kind, 'activity'); assert.equal(p.excursions.length, 1);
  assert.deepEqual([p.excursions[0].name, p.excursions[0].duration, p.excursions[0].price.amount_cents], ['Reef snorkel', '3.5 hours', 6999]);
});

test('unstated price basis stays unknown, impossible dates are dropped', () => {
  assert.equal(priceText('from $499').basis, null);
  assert.equal(isoDate('02302027'), null); assert.equal(isoDate('2027-02-30'), null);
});

test('endpoint: refusal and bot check become a partial plan, unknown hosts are rejected', async () => {
  const real = globalThis.fetch;
  const call = async (url, reply) => {
    globalThis.fetch = async u => String(u).includes('supabase') ? new Response('{}') : reply();
    const r = await onRequestPost({ request: new Request('https://x.test', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ url }) }) });
    return [r.status, await r.json()];
  };
  try {
    for (const reply of [() => new Response('no', { status: 403 }), () => new Response('<title>Just a moment...</title>', { headers: { 'content-type': 'text/html' } }), () => { throw new TypeError('reset'); }]) {
      const [status, body] = await call(CARNIVAL, reply);
      assert.equal(status, 200); assert.equal(body.plan.blocked, true); assert.equal(body.plan.end_date, '2027-03-14');
    }
    assert.equal((await call('https://evil.example/', () => new Response('')))[0], 400);
    assert.equal((await call(CARNIVAL, () => new Response('', { status: 302, headers: { location: 'https://evil.example/' } })))[0], 400);
  } finally { globalThis.fetch = real; }
});

test('cruise line data fills dated fares and excursions; a refused page still works', async () => {
  const { readCruiseLine, offLimits, portSlug } = await import('../functions/lib/cruise-lines.js');
  const get = async url => url.includes('/plp/search/') ? { productCategorySearchPageData: { pagination: { totalNumberOfResults: 1 }, results: [{ name: 'Reef', url: '/shore-excursions/nassau/reef-1', price: { value: 50, currencyIso: 'USD' }, shoreExData: { durationAmount: 5, durationType: 'H', childBasePriceData: { value: 40, currencyIso: 'USD' } } }] } } : {
    taxesIncludedUSEnabled: true, itineraries: [{ code: 'CBW', itineraryTitle: '7-Day Eastern Caribbean', shipName: 'Carnival Celebration', departurePortName: 'Miami, FL',
      leadSailing: { departureDate: '2027-03-07T00:00:00.000Z', schedule: [{ day: 1, date: '2027-03-07T00:00:00', port: 'Miami', depart: '2027-03-07T15:30:00' }, { day: 2, date: '2027-03-08T00:00:00', port: 'Nassau', arrive: '2027-03-08T08:00:00', depart: '2027-03-08T17:00:00' }, { day: 7, port: 'Ship Meetups' }] },
      sailings: [{ departureDate: '2027-03-07T00:00:00.000Z', arrivalDate: '2027-03-14T00:00:00.000Z', lowestPrice: 560, rooms: { interior: { price: 560, priceCurrency: 'USD' }, suite: { price: 900, priceCurrency: 'USD', soldOut: true } } }] }] };
  const u = new URL(CARNIVAL), line = await readCruiseLine(u, get), p = readTrip({ url: u, html: null }, [], null, line).plan;
  assert.equal(p.blocked, false); assert.deepEqual(p.missing, []);
  assert.deepEqual([p.rooms[0].price.amount_cents, p.rooms[0].price.occupancy, p.rooms[0].price.taxes_included], [56000, 2, null]);
  assert.equal(p.rooms[1].sold_out, true); assert.equal(p.rooms[1].price, null);
  assert.deepEqual([p.excursions[0].port, p.excursions[0].date, p.excursions[0].child_price.amount_cents], ['Nassau', '2027-03-08', 4000]);
  const undated = await readCruiseLine(new URL(CARNIVAL.replace('&sailDate=03072027', '')), get);
  assert.deepEqual([undated.start_date, undated.rooms.length, undated.sailings.length], [null, 0, 1]);
  assert.equal(await readCruiseLine(u, async () => { throw Error('403'); }), null);
  // The search can still show a fare for a type the booking step says has none left.
  const gone = await readCruiseLine(u, async (url, body) => { if (body) throw Object.assign(Error('x'), { status: 409 }); const d = structuredClone(await get(url)); if (d.itineraries) { d.itineraries[0].shipCode = 'CB'; d.itineraries[0].sailings[0].sailingId = '1'; } return d; });
  assert.deepEqual([gone.rooms[0].sold_out, gone.rooms[0].available, gone.rooms[0].price], [true, false, null]);
  assert.equal(portSlug('RelaxAway, Half Moon Cay™'), 'half-moon-cay');
  assert.equal(offLimits(new URL('https://www.royalcaribbean.com/room-selection/type')), true);
  assert.equal(offLimits(new URL('https://www.royalcaribbean.com/itinerary/x')), false);
});

test('ship page tiles give stateroom descriptions and photos', async () => {
  const { shipStaterooms } = await import('../functions/api/cruise-preview.js');
  const [room] = shipStaterooms(`<article><figure style="background-image: url('/-/media/interior.jpg');"></figure><h3>Interior Staterooms</h3><p class="tile__description">A cozy room<sup>&reg;</sup>, fully d&eacute;cor</p></article><article><h3>Deck Plans</h3><p class="description">x</p></article>`, 'https://www.carnival.com/cruise-ships/x');
  assert.deepEqual([room.cabin_name, room.description, room.image_url], ['Interior stateroom', 'A cozy room®, fully décor', 'https://www.carnival.com/-/media/interior.jpg']);
});

test('refused stay, tour, car and flight links keep what the address says', () => {
  const car = read('https://turo.com/us/en/suv-rental/united-states/miami-fl/bmw/x6-m/3446262?startDate=03%2F07%2F2027&startTime=10%3A00&endDate=03%2F14%2F2027&endTime=09%3A30', null);
  assert.deepEqual([car.kind, car.car.model, car.car.pickup, car.start_date, car.end_date, car.start_time, car.end_time], ['car', 'BMW X6 M', 'Miami, FL', '2027-03-07', '2027-03-14', '10:00', '09:30']);
  const tour = read('https://www.viator.com/tours/Nassau/Nassau-Snorkel-Bahamas-Adventure/d420-2712SNORKEL', null);
  assert.deepEqual([tour.kind, tour.name, tour.place], ['activity', 'Nassau Snorkel Bahamas Adventure', 'Nassau']);
  const hotel = read('https://www.booking.com/hotel/us/fontainebleau-miami-beach.html?checkin=2027-03-07&checkout=2027-03-11&group_adults=2', null);
  assert.deepEqual([hotel.name, hotel.nights, hotel.guests, hotel.missing], ['Fontainebleau Miami Beach', 4, 2, ['place', 'price']]);
  const air = read('https://www.expedia.com/Flights-Search?trip=roundtrip&leg1=from:ATL,to:MIA,departure:03/06/2027TANYT&leg2=from:MIA,to:ATL,departure:03/14/2027TANYT&passengers=adults:2', null);
  assert.deepEqual([air.kind, air.guests, air.start_date, air.end_date, air.flight.legs.length], ['flight', 2, '2027-03-06', '2027-03-14', 2]);
});

const plan = (url, extra = {}) => { const p = read(url, null); return { ...p, ...extra, cruise: p.cruise && { ...p.cruise, ...extra.cruise } }; };
const usd = (n, basis = 'per_person') => ({ amount_cents: n * 100, currency: 'USD', basis, occupancy: 2, taxes_included: null });
const AGENCY = 'https://www.cruisecritic.com/cruise/1';
const stop = (day, place) => ({ day, date: '2027-03-0' + (6 + day), place, arrive: '08:00', depart: null, images: [] });

test('several links: gaps fill, the first value stays, disagreements are listed', async () => {
  const { mergePlans } = await import('../shared/merge-plans.js');
  const agency = plan(AGENCY, { kind: 'cruise', start_date: '2027-03-07', end_date: '2027-03-14', final_payment_date: '2026-12-07', cruise: { ship: 'Celebration', departure_port: 'Miami' }, rooms: [{ category: 'Interior', name: 'Interior stateroom', images: ['https://a/1.jpg'], price: usd(540) }] });
  const line = plan(CARNIVAL, { rooms: [{ category: 'Interior', name: 'Interior stateroom', images: [], price: usd(560) }], itinerary: [stop(1, 'Miami'), stop(2, 'Nassau')], cruise: { departure_port: 'Miami, FL' } });
  const tour = plan('https://www.viator.com/tours/Nassau/Nassau-Snorkel-Bahamas-Adventure/d420-2712SNORKEL');
  const m = mergePlans([line, agency, tour]);
  assert.equal(m.rooms[0].price.amount_cents, 56000); assert.deepEqual(m.rooms[0].images, ['https://a/1.jpg']);
  assert.deepEqual(m.conflicts.map(c => [c.label, c.options.length]), [['Interior stateroom price', 2]]);
  assert.equal(m.final_payment_date, '2026-12-07'); assert.equal(m.itinerary.length, 2);
  assert.deepEqual([m.excursions[0].name, m.excursions[0].date], ['Nassau Snorkel Bahamas Adventure', '2027-03-08']);
  assert.deepEqual(m.missing, []); assert.equal(m.sources.length, 3);
});

test('a link for another sailing never lends its fares', async () => {
  const { mergePlans, groupPlans } = await import('../shared/merge-plans.js');
  const a = plan(CARNIVAL), b = plan(CARNIVAL.replace('03072027', '03212027'), { rooms: [{ name: 'Suite stateroom', images: [], price: usd(1) }] });
  const m = mergePlans([a, b]);
  assert.equal(m.rooms.length, 0); assert.equal(m.set_aside[0].reason, 'different dates'); assert.deepEqual(m.conflicts[0].options.map(o => o.value), ['2027-03-07', '2027-03-21']); assert.equal(m.conflicts[0].remerge, true);
  assert.equal(mergePlans([b, a]).rooms.length, 1); assert.equal(m.start_date, '2027-03-07');
  const undated = plan(CARNIVAL.replace('sailDate=03072027&', '')), three = mergePlans([undated, a, b]);
  assert.equal(three.rooms.length, 0); assert.equal(three.start_date, '2027-03-07'); assert.equal(three.set_aside.length, 1);
  assert.equal(groupPlans([a, b]).length, 2);
});

test('pasted links sort into items', async () => {
  const { groupPlans } = await import('../shared/merge-plans.js');
  const cruise = plan(CARNIVAL, { itinerary: [stop(2, 'Nassau')] });
  const g = groupPlans([plan('https://www.viator.com/tours/Nassau/Reef/d1-2'), plan('https://www.airbnb.com/rooms/1?check_in=2027-03-06'), cruise, plan('https://www.airbnb.com/rooms/2?check_in=2027-03-06'), plan('https://www.viator.com/tours/Rome/Colosseum/d1-3')]);
  assert.deepEqual(g.map(p => [p.kind, p.sources.length]), [['stay', 1], ['cruise', 2], ['stay', 1], ['activity', 1]]);
});

test('endpoint: several links, one of them unsupported', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async u => String(u).includes('supabase') ? new Response('{}') : new Response('no', { status: 403 });
  const post = async body => { const r = await onRequestPost({ request: new Request('https://x.test', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify(body) }) }); return [r.status, await r.json()]; };
  try {
    const [status, body] = await post({ urls: [CARNIVAL, CARNIVAL, 'https://evil.example/', 'not a link'] });
    assert.equal(status, 200); assert.equal(body.plans.length, 1); assert.deepEqual(body.sources.map(s => !!s.error), [false, true, true]);
    assert.equal((await post({ urls: [] }))[0], 400); assert.equal((await post({ urls: Array.from({ length: 7 }, (_, i) => CARNIVAL + i) }))[0], 400);
  } finally { globalThis.fetch = real; }
});

test('ship page slider: named rooms with photos; page headings are not rooms', async () => {
  const { shipStaterooms, extractCabinSubtypes } = await import('../functions/api/cruise-preview.js');
  const slide = (t, f) => `<div title="${t}" style="height:100%; background-image: url('/-/media/${f}.jpg')"></div>`;
  const src = 'https://www.carnival.com/cruise-ships/carnival-firenze';
  const rooms = shipStaterooms(`<h2>INSIDE THIS SHIP</h2>${slide('Carnival Firenze Interior with Porthole Stateroom', 'a')}${slide('Carnival Firenze Interior with Porthole Stateroom Floorplan', 'a_fl')}<span class="caption"><p>Two portholes.</p></span>${slide('Carnival Firenze Interior Stateroom', 'b')}`, src);
  assert.deepEqual(rooms.map(r => [r.cabin_name, r.images.length, r.description]), [['Interior with Porthole Stateroom', 2, 'Two portholes.'], ['Interior stateroom', 1, '']]);
  assert.deepEqual(extractCabinSubtypes('<h2>INSIDE THIS SHIP</h2><p>Layers</p>', src, true), []);
});

test('Carnival: every named room gets its own price, total and per-guest fares', async () => {
  const { carnivalRooms } = await import('../functions/lib/cruise-lines.js');
  const offer = (code, name, price, room, guests, isGtee = false) => ({ code, name, isGtee, price, selfServiceDisplayPrice: room, guestsPrices: guests });
  const list = (types, tax = 110.68) => ({ sailingCurrency: 'USD', taxesAndFeesPerPerson: tax, cabins: [{ guestPrices: [{ gratuity: 119 }], options: { stateroomTypes: types } }] });
  const ship = { StateroomTypes: [['FNISHV', 'Terrazza Interior'], ['FNISSTP', 'Interior with Portholes'], ['FNSUSUL', 'Ocean Suite']].map(([StateRoomTypeCode, StateRoomTitle]) => ({ StateRoomTypeCode, StateRoomTitle, StateRoomDescription: '<p>Cozy</p>', StateRoomDescription2: '<ul><li>Safe</li></ul>', StateRoomImages: [{ Src: '/-/media/a.jpg' }, { Src: '//evil.example/b.jpg' }] })) };
  const rooms = carnivalRooms(ship, [list([offer('FNIS', 'Interior', 379, 758, [268.32, 268.32], true), offer('FNISHV', 'Terrazza Interior', 619, 1238, [508.32, 508.32])]), null], new Set(['Suite']), { guests: 2, currency: 'USD' });
  const by = name => rooms.find(r => r.name === name), terrazza = by('Terrazza Interior');
  assert.deepEqual([terrazza.price.amount_cents, terrazza.price.taxes_included, terrazza.total.amount_cents, terrazza.guest_fares], [61900, true, 123800, [61900, 61900]]);
  assert.deepEqual([terrazza.images, terrazza.amenities], [['https://www.carnival.com/-/media/a.jpg'], ['Safe']]);
  assert.equal(by('Interior stateroom').assigned, true);
  assert.deepEqual([by('Interior with Portholes').available, by('Interior with Portholes').price], [false, null]);
  assert.equal(by('Ocean Suite').sold_out, true);
  // Third and fourth guests pay less, and a total that doesn't add up is not called tax-included.
  const four = carnivalRooms(null, [list([offer('FNIS', 'Interior', 292, 1168, [268.32, 268.32, 94.32, 94.32], true)])], new Set(), { guests: 4, currency: 'USD' })[0];
  assert.deepEqual(four.guest_fares, [37900, 37900, 20500, 20500]);
  const odd = carnivalRooms(null, [list([offer('FNIS', 'Interior', 379, 758, [379, 379], true)])], new Set(), { guests: 2, currency: 'USD' })[0];
  assert.deepEqual([odd.price.taxes_included, odd.guest_fares], [null, null]);
});

test('Norwegian: ship rooms with size, sleeps and decks, no invented prices', async () => {
  const { norwegianRooms, readCruiseLine, offLimits, sqft } = await import('../functions/lib/cruise-lines.js');
  const label = t => `<div class="legend__label x"><p>${t}</p></div>`;
  const html = `<div class="statelist__images"><img src="/adobe/dynamicmedia/deliver/a.webp?w=1&amp;q=2"></div><div class="statelist__title cmp-title"><h3>The Haven Owner&#39;s Suite</h3></div><div class="statelist__description"><p>Private.</p></div>${['Up to 8 Guests', '1607 - 2,100 Sq. Ft. Total', 'Aft Location', 'Deck 14', 'Category H2'].map(label).join('')}<div class="statelist__title"><h3>Solo Inside</h3></div>`;
  const [suite, solo] = norwegianRooms(html);
  assert.deepEqual([suite.name, suite.category, suite.capacity, suite.size_sqft, suite.location, suite.decks, suite.code, suite.price], ["The Haven Owner's Suite", 'Suite', 8, { min: 1607, max: 2100 }, 'Aft', '14', 'H2', null]);
  assert.deepEqual(suite.images, ['https://www.ncl.com/adobe/dynamicmedia/deliver/a.webp?w=1&q=2']);
  assert.deepEqual([solo.category, solo.images, solo.size_sqft], ['Interior', [], null]);
  let asked;
  const u = new URL('https://www.ncl.com/cruises/ENCORE7MIARTBBPIGECMIA'), line = await readCruiseLine(u, null, async x => { asked ||= x; return html; });
  assert.equal(asked, 'https://www.ncl.com/cruise-ships/norwegian-encore/staterooms/options');
  const p = readTrip({ url: u, html: null }, [], null, line).plan;
  assert.deepEqual([p.cruise.ship, p.nights, p.cruise.departure_port, p.rooms[0].size_sqft.max], ['Norwegian Encore', 7, 'Miami', 2100]);
  assert.ok(p.missing.includes('room_prices'));
  assert.equal(offLimits(new URL('https://www.ncl.com/vacation-builder/planning/cruise-itinerary')), true);
  assert.equal(offLimits(u), false);
  assert.deepEqual(sqft('156 - 285 sq. ft. stateroom'), { min: 156, max: 285 });
});

test('merging links keeps a room total with the price it belongs to', async () => {
  const { mergePlans } = await import('../shared/merge-plans.js');
  const plan = room => ({ ...read(CARNIVAL, null), rooms: [{ category: 'Interior', name: 'Interior', description: null, capacity: null, sold_out: null, price: null, images: [], amenities: [], ...room }] });
  const usd = amount_cents => ({ amount_cents, currency: 'USD', basis: 'per_person' });
  const [r] = mergePlans([plan({ price: usd(40000) }), plan({ price: usd(39900), total: { amount_cents: 79800 }, guest_fares: [39900, 39900], size_sqft: { min: 150, max: 180 } })]).rooms;
  assert.deepEqual([r.price.amount_cents, r.total, r.guest_fares, r.size_sqft], [40000, null, null, { min: 150, max: 180 }]);
});

test('outgoing requests stop at the limit and shared ones are sent once', async () => {
  const { outgoing } = await import('../functions/api/cruise-preview.js'), web = outgoing(0);
  await assert.rejects(web.fetch('https://x.test'), /Too many/);
  let n = 0; const load = async () => ++n;
  assert.deepEqual(await Promise.all([web.once('a', load), web.once('a', load)]), [1, 1]);
});

test('fare, taxes, gratuity and insurance come apart and add back up to the room total', async () => {
  const { carnivalRooms, dailyGratuity } = await import('../functions/lib/cruise-lines.js');
  const guest = (price, insurance) => ({ price, gratuity: 119, insurance, taxesAndFees: 110.68 });
  const list = { sailingCurrency: 'USD', taxesAndFeesPerPerson: 110.68, cabins: [{ options: { stateroomTypes: [{ code: 'FNISHV', name: 'Terrazza Interior', price: 412, selfServiceDisplayPrice: 1648, guestsPrices: [508.32, 508.32, 94.32, 94.32], rate: { priceDetails: { deposit: 196, guestPrices: [guest(508.32, 95), guest(508.32, 95), guest(94.32, 49), guest(94.32, 49)] } } }] } }] };
  const [r] = carnivalRooms(null, [list], new Set(), { guests: 4, currency: 'USD' });
  assert.deepEqual(r.guest_costs[0], { fare: 50832, taxes_fees: 11068, gratuity: 11900, insurance: 9500 });
  assert.equal(r.guest_costs[3].insurance, 4900);
  assert.equal(r.guest_costs.reduce((n, g) => n + g.fare + g.taxes_fees, 0), r.total.amount_cents);
  assert.deepEqual([r.insurance.amount_cents, r.insurance.basis, r.gratuities.amount_cents, r.deposit.amount_cents], [9500, 'per_person', 11900, 19600]);
  const royal = '<p>$21.00 USD per guest, per day will be applied to guests sailing on any suite; and $18.50 USD per guest, per day will be applied to guests sailing on all other stateroom categories.</p>';
  assert.deepEqual(dailyGratuity(royal, 'royal'), { suite: 21, other: 18.5 });
  assert.deepEqual(dailyGratuity('<li>$25.00 USD per person per day for The Haven and Suites;</li><li>$20.00 USD per person per day for Club Balcony Suite and below;</li>', 'norwegian'), { suite: 25, other: 20 });
  assert.equal(dailyGratuity('<p>Gratuities vary.</p>', 'royal'), null);
});

test('Carnival excursions: every page is read, repeats dropped, full description kept', async () => {
  const { carnivalOutings, readCruiseLine, lines } = await import('../functions/lib/cruise-lines.js');
  const item = n => ({ name: 'Tour ' + n, url: '/shore-excursions/nassau/tour-' + n, summary: 'Short.', description: '<p><strong>Fun:</strong> Sun &amp; sand.<br />\n<br />\n<strong>What’s Included:</strong></p>\n<ul>\n\t<li>Lunch.</li>\n\t<li>Wi-Fi.</li>\n</ul>\n', shoreExData: { portData: { name: 'Nassau' } } });
  const pages = [[1, 2], [2, 3], [4]];
  const get = async url => { const n = Number(new URL(url).searchParams.get('page')); if (n === 2) throw Error('x'); return { productCategorySearchPageData: { pagination: { numberOfPages: 3, totalNumberOfResults: 4 }, results: pages[n].map(item) } }; };
  const list = await carnivalOutings('nassau', get);
  assert.deepEqual([list.results.map(r => r.name), list.total], [['Tour 1', 'Tour 2', 'Tour 3'], 4]);
  const one = await readCruiseLine(new URL('https://www.carnival.com/shore-excursions/nassau/tour-3'), get);
  assert.deepEqual([one.name, one.excursions.length, one.excursions[0].description], ['Tour 3', 1, 'Short.']);
  assert.equal(one.excursions[0].details, 'Fun: Sun & sand.\n\nWhat’s Included:\n- Lunch.\n- Wi-Fi.');
  assert.equal(lines(''), '');
});
