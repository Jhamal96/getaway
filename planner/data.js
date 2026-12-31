// Nothing here is sample data. The planner starts with no trips and one person, the organizer.
const HOST='alain',TONES=['teal','plum','sun','lilac','clay','ink'];
const SEED=()=>({v:5,me:HOST,trip:null,people:{[HOST]:{name:'Alain',n:0}},trips:[]});
const PEOPLE={}; // id: {name, tone, n}, refilled from the saved people
const who=p=>PEOPLE[p]||{name:'Someone',tone:'ink',n:999};
const folk=t=>Object.keys(t.people).sort((a,b)=>who(a).n-who(b).n||(a<b?-1:1));
const clone=o=>JSON.parse(JSON.stringify(o));

const PLACES={ // [longitude, latitude], only places the map picture covers
  'Miami':[-80.17,25.77],'Fort Lauderdale':[-80.12,26.09],'Port Canaveral':[-80.62,28.41],'Orlando':[-81.38,28.54],'Tampa':[-82.45,27.95],'Key West':[-81.79,24.56],'Jacksonville':[-81.63,30.39],'St. Augustine':[-81.31,29.9],'West Palm Beach':[-80.05,26.72],'Destin':[-86.49,30.39],'Panama City Beach':[-85.8,30.18],'Pensacola':[-87.21,30.42],
  'Atlanta':[-84.43,33.64],'Savannah':[-81.09,32.08],'Charleston':[-79.93,32.78],'Hilton Head':[-80.75,32.2],'Myrtle Beach':[-78.89,33.69],'Charlotte':[-80.84,35.23],'Asheville':[-82.55,35.6],'Raleigh':[-78.64,35.78],'Outer Banks':[-75.62,35.9],'Norfolk':[-76.29,36.85],'Virginia Beach':[-75.98,36.85],'Richmond':[-77.44,37.54],
  'Gatlinburg':[-83.51,35.71],'Pigeon Forge':[-83.55,35.79],'Nashville':[-86.78,36.16],'Memphis':[-90.05,35.15],'Chattanooga':[-85.31,35.05],'Knoxville':[-83.92,35.96],'Louisville':[-85.76,38.25],'St. Louis':[-90.2,38.4],'Birmingham':[-86.8,33.52],'Mobile':[-88.04,30.69],'New Orleans':[-90.07,29.95],'Biloxi':[-88.89,30.4],
  'Houston':[-95.37,29.76],'Galveston':[-94.8,29.3],'Dallas':[-96.8,32.78],'Austin':[-97.74,30.27],'San Antonio':[-98.49,29.42],
  'Nassau':[-77.34,25.08],'Freeport':[-78.7,26.53],'Bimini':[-79.28,25.73],'Half Moon Cay':[-75.95,24.57],'Celebration Key':[-78.6,26.52],'CocoCay':[-77.94,25.82],'Great Stirrup Cay':[-77.91,25.83],'Ocean Cay':[-79.21,25.42],'Castaway Cay':[-77.53,26.08],'Lookout Cay':[-77.13,25.86],'Princess Cays':[-76.22,24.63],'Exuma':[-75.77,23.52],
  'Amber Cove':[-70.73,19.83],'Puerto Plata':[-70.69,19.79],'Punta Cana':[-68.37,18.58],'La Romana':[-68.97,18.43],'Santo Domingo':[-69.93,18.47],'Labadee':[-72.24,19.78],'Grand Turk':[-71.14,21.43],'Turks and Caicos':[-72.27,21.79],'Providenciales':[-72.27,21.79],
  'San Juan':[-66.11,18.46],'St. Thomas':[-64.93,18.34],'St. Croix':[-64.7,17.73],'Tortola':[-64.62,18.43],'St. Maarten':[-63.05,18.03],'St. Kitts':[-62.72,17.3],'Antigua':[-61.85,17.12],'Bermuda':[-64.78,32.3],
  'Montego Bay':[-77.92,18.47],'Falmouth':[-77.65,18.49],'Ocho Rios':[-77.1,18.41],'Kingston':[-76.79,17.99],'Negril':[-78.35,18.27],'Grand Cayman':[-81.38,19.29],'George Town':[-81.38,19.29],'Havana':[-82.37,23.11],
  'Cozumel':[-86.95,20.51],'Cancun':[-86.85,21.16],'Playa del Carmen':[-87.07,20.63],'Tulum':[-87.47,20.21],'Costa Maya':[-87.7,18.73],'Progreso':[-89.66,21.28],'Belize City':[-88.19,17.5]};
const plain=s=>' '+String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\bsaint\b/g,'st').replace(/[^a-z0-9]+/g,' ').trim()+' ';
const PLACE_KEYS=Object.keys(PLACES).sort((a,b)=>b.length-a.length).map(k=>[plain(k),k]);
// "Nassau, Bahamas" and "Port of Miami" both find their place.
const findPlace=s=>s?PLACE_KEYS.find(([p])=>plain(s).includes(p))?.[1]:undefined;
const known=t=>{const all=t.days.map(d=>d.place).filter(Boolean);return(all.length?all:[t.place]).map(findPlace).filter((p,i,a)=>p&&p!==a[i-1])};
const placesOf=t=>{const all=t.days.map(d=>d.place).filter(Boolean);return[...new Set((all.length?all:[t.place].filter(Boolean)).filter(p=>!/\bat sea\b/i.test(p)))]};

const ROOMS=()=>[
  {id:'in',name:'Interior',about:'No window',price:null},{id:'ov',name:'Ocean view',about:'A window',price:null},
  {id:'ba',name:'Balcony',about:'Your own outdoor space',price:null},{id:'su',name:'Suite',about:'The largest rooms',price:null}];
// Real offers found on the pages named here. The organizer decides which ones the group sees.
const FOUND={on:'2026-12-31',list:[
 {id:'save25',line:'Carnival',name:'SAVE25 promo code',code:'SAVE25',gives:'Up to $20 off a room on 2 to 5 day cruises, or up to $25 on 6 days and longer.',terms:'New bookings only. It does not combine with other offers.',until:'2027-01-02',sails:'2029-04-30',from:'Carnival',url:'https://www.carnival.com/legal/specials-terms-conditions'},
 {id:'early',line:'Carnival',name:'Early Saver sale',gives:'Deposits from $49 per person, up to $50 onboard credit per room, and free 3rd and 4th guests on select sailings.',terms:'New bookings where Early Saver is offered. The deposit is not refundable.',until:'2027-01-03',sails:'2029-04-30',from:'Carnival',url:'https://www.carnival.com/legal/specials-terms-conditions'},
 {id:'great',line:'Carnival',name:'A Toast to Great Rates sale',gives:'Onboard credit of up to $25 a room on 2 to 5 day cruises, or up to $50 on 6 days and longer.',terms:'New bookings on select sailings where Early Saver has ended.',until:'2027-01-03',sails:'2027-04-30',from:'Carnival',url:'https://www.carnival.com/legal/specials-terms-conditions'},
 {id:'drinks',line:'Carnival',name:'Priceline drink credit',gives:'$25 to $200 to spend on board per room, by room type and length.',terms:'New bookings of 4 nights or more made at Priceline. Some ships may be left out.',until:'2027-01-04',sails:'2027-12-31',from:'Priceline',url:'https://cruises.priceline.com/promotion/carnival-cruises.do'},
 {id:'insider',line:'Carnival',name:'Priceline onboard credit',gives:'Onboard credit that starts at $25 for bookings of $750 and grows with the price.',terms:'New bookings made at Priceline. Send in their form at least 22 days before you sail.',until:'2027-12-31',sails:'2028-12-31',from:'Priceline',url:'https://cruises.priceline.com/promotion/carnival-cruises.do'},
 {id:'united',line:'Carnival',name:'United bonus miles',gives:'2 extra miles per $1 on balcony rooms and suites, up to 45,000 miles.',needs:'Needs a United MileagePlus account',terms:'New bookings made at United Cruises.',until:'2027-01-31',sails:'2028-12-31',from:'United Cruises',url:'https://cruises.united.com/promotion/carnival-cruises.do'},
 {id:'past',line:'Carnival',name:'Past guest onboard credit',gives:'$50 onboard credit per room, or $25 for one person alone.',needs:'Needs a Carnival past guest account',terms:'For select members, on new bookings made with Direct Line Cruises.',until:'',sails:'',from:'Direct Line Cruises',url:'https://directlinecruises.com/deals/cruise-sales/carnival-cruise-promotions'},
 {id:'military',line:'Carnival',name:'Military rate',gives:'A lower fare for active, retired, reserve and National Guard members and veterans.',needs:'Needs proof of military service',terms:'One cabin per member, who must sail in it. Not for group bookings.',until:'',sails:'',from:'Military Cruise Deals',url:'https://www.militarycruisedeals.com/carnival-cruise-military-discount/'},
 {id:'shore',line:'Carnival',name:'10% off shore excursions',code:'shoredlc16',gives:'10% off excursions booked at ShoreExcursionsGroup.com.',terms:'For new cruise bookings made with Direct Line Cruises. These are not Carnival’s own excursions.',until:'',sails:'',from:'Direct Line Cruises',url:'https://directlinecruises.com/deals/cruise-sales/carnival-cruise-promotions'},
 {id:'group',line:'Carnival',name:'Group of 8 cabins',gives:'One guest’s cruise fare free for every 8 cabins, based on the average fare. Taxes and port fees are still owed.',terms:'At least 8 cabins and 16 guests booked as a group. Ask before anyone books alone.',until:'',sails:'',from:'Military Cruise Deals',url:'https://www.militarycruisedeals.com/carnival-cruise-military-discount/'}]};

const COVERS=['coast','beach','sea','miami','nassau','palm','lake','cabin'];

// Changes waiting for a yes before the live site is touched.
const QUEUE=[
 {id:'plus',name:'Plus ones',about:'You set how many guests each person may bring. Their guests count in every split and total.'},
 {id:'vifp',name:'Carnival guest number',about:'Each person adds it when they join. Only they and you can see it.'},
 {id:'tipdays',name:'Gratuities by room and nights',about:'$17 a day in a standard room and $19 in a suite, for every night and guest.'},
 {id:'offers',name:'Offers you pick for the group',about:'Current offers, checked every day, with what account each needs. Only the ones you turn on are shown.'},
 {id:'payme',name:'Ways to pay you',about:'Buttons for your own payment accounts. You confirm what arrived.'},
 {id:'look',name:'The look from your video',about:'Sage background, white cards, green route dots, a light map and a trip calendar on every page.'},
 {id:'pin',name:'A PIN for each traveler',about:'They type six digits at the top left and see the trip as themselves.'},
 {id:'pinpage',name:'Your private PIN page',about:'Only you can open it. You set, change or turn off each PIN there.'},
 {id:'fullpage',name:'Details from the full page',about:'Ports, times, fares and excursions from the real page, added after you review them.'},
 {id:'links',name:'Several links for one booking',about:'Details from each link combine. If two disagree, you pick which is right.'},
 {id:'own',name:'Your own trips and people',about:'Add, edit and delete trips, people, days and bookings.'},
 {id:'layouts',name:'Three layouts',about:'Tab bar on phones, top bar on tablets, sidebar on desktop.'},
 {id:'home',name:'Trip dashboard',about:'Countdown, your share, route, flights and what is still open.'},
 {id:'import',name:'Paste a link, then review',about:'Details in the link are filled in. The live site will also read the page itself.'},
 {id:'rooms',name:'Staterooms and roommates',about:'Everyone picks a room and sees the price change.'},
 {id:'invite',name:'Invite page',about:'Friends see the whole cost before they say yes.'},
 {id:'receipt',name:'Itemized receipt',about:'Airbnb, car, airfare, cruise and trip fee, line by line.'},
 {id:'days',name:'Day by day with a map',about:'Ports, times and excursions you can add.'}];
