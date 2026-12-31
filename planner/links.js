// Reads what a booking link says about itself. This page cannot open other sites, so nothing else is known.
const SITES=[['carnival.com','Carnival','cruise'],['royalcaribbean.com','Royal Caribbean','cruise'],['ncl.com','Norwegian','cruise'],['celebritycruises.com','Celebrity','cruise'],['princess.com','Princess','cruise'],['msccruises','MSC','cruise'],['msccruisesusa.com','MSC','cruise'],['virginvoyages.com','Virgin Voyages','cruise'],['disneycruise','Disney Cruise Line','cruise'],
 ['airbnb.','Airbnb','stay'],['vrbo.com','Vrbo','stay'],['booking.com','Booking.com','stay'],['hotels.com','Hotels.com','stay'],['marriott.com','Marriott','stay'],['hilton.com','Hilton','stay'],['hyatt.com','Hyatt','stay'],
 ['turo.com','Turo','car'],['hertz.com','Hertz','car'],['enterprise.com','Enterprise','car'],['avis.com','Avis','car'],['budget.com','Budget','car'],['rentalcars.com','Rentalcars.com','car'],
 ['delta.com','Delta','flight'],['united.com','United','flight'],['aa.com','American Airlines','flight'],['southwest.com','Southwest','flight'],['jetblue.com','JetBlue','flight'],['spirit.com','Spirit','flight'],['flyfrontier.com','Frontier','flight'],
 ['viator.com','Viator','activity'],['getyourguide.com','GetYourGuide','activity'],['tripadvisor.com','Tripadvisor','activity'],['expedia.com','Expedia',null],['kayak.com','Kayak',null],['google.com','Google',null]];
function isoDate(s){
  s=String(s||'').trim();let m,y,mo,d;
  if(m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))[,y,mo,d]=m;
  else if(m=s.match(/^(\d{4})(\d{2})(\d{2})$/)&&+s.slice(0,4)>=2020&&+s.slice(0,4)<2100?s.match(/^(\d{4})(\d{2})(\d{2})$/):null)[,y,mo,d]=m;
  else if(m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/)||s.match(/^(\d{2})(\d{2})(\d{4})$/))[,mo,d,y]=m;
  else return'';
  const x=new Date(Date.UTC(+y,mo-1,+d));
  return+y>=2020&&+y<2100&&x.getUTCMonth()===mo-1&&x.getUTCDate()===+d?x.toISOString().slice(0,10):''}
const addDays=(s,n)=>{const[y,m,d]=s.split('-').map(Number);return new Date(Date.UTC(y,m-1,d+n)).toISOString().slice(0,10)};
const words=s=>{try{s=decodeURIComponent(s)}catch{}return s.replace(/\.html?$/,'').replace(/[-_+]+/g,' ').trim().replace(/(^|\s)([a-z])/g,(m,a,b)=>a+b.toUpperCase()).replace(/ (And|Of|The|To|In|At) /g,x=>x.toLowerCase())};
const tidy=s=>words(s.replace(/-cruise$/i,'')).replace(/^(\d+) (Day|Night)\b/,(m,n,w)=>n+'-'+w.toLowerCase());
function parseLink(u){
  const host=u.hostname.toLowerCase().replace(/^www\./,''),path=u.pathname,q={};
  for(const src of[u.search,u.hash.includes('=')?u.hash.replace(/^#[^?]*\?|^#/,''):''])for(const[k,v]of new URLSearchParams(src))q[k.toLowerCase().replace(/[^a-z0-9]/g,'')]??=v;
  const get=(...ks)=>{for(const k of ks)if(q[k])return q[k];return''},date=(...ks)=>{for(const k of ks){const d=isoDate(q[k]);if(d)return d}return''};
  const site=SITES.find(s=>s[0].endsWith('.')||!s[0].includes('.')?host.includes(s[0]):host===s[0]||host.endsWith('.'+s[0]));
  let kind=site?.[2]||(/cruise/.test(host)||/\/cruises?\b/i.test(path)?'cruise':/\/flights?\b/i.test(path)||/flight|airline/.test(host)?'flight':/\/cars?\b|car-?rental/i.test(path)?'car':/hotel|\/stays?\b/i.test(host+path)?'stay':'other');
  const d={provider:site?.[1]||host.split('.').slice(-2)[0].replace(/^./,x=>x.toUpperCase())},got=[];
  if(/\/shore-excursions?\//i.test(path))kind='activity';
  const inPath=[...path.matchAll(/\d{4}-\d{2}-\d{2}/g)].map(m=>isoDate(m[0])).filter(Boolean);
  d.start=date('saildate','checkin','checkindate','arrival','arrivaldate','chkin','startdate','start','pickupdate','departuredate','departdate','departure1','date','d1')||(kind==='flight'?date('departure'):'')||inPath[0]||'';
  d.end=date('checkout','checkoutdate','chkout','enddate','end','dropoffdate','returndate','d2')||(kind==='stay'?date('departure','departuredate'):'')||inPath[1]||'';
  if(d.end&&d.start&&d.end<d.start)d.end='';
  let m;
  if(kind==='cruise'){
    const n=+((path.match(/(\d{1,2})-(?:day|night)s?\b/i)||[])[1]||0);
    if(d.start&&!d.end&&n)d.end=addDays(d.start,n);
    if(site?.[1]==='Carnival'&&(m=path.match(/\/itinerary\/([^/]+)\/([^/]+)\/([^/]+)/i))){d.sub=tidy(m[1]);d.from=words(m[2]);d.name='Carnival '+words(m[3])}
    else if(m=path.match(/(\d{1,2}-(?:day|night)-[^/]*?)-from-([^/]+?)-on-([a-z]+(?:-of-the-seas)?)/i)){d.sub=tidy(m[1]);d.from=words(m[2]);d.name=words(m[3])+(site?.[1]==='Royal Caribbean'&&!/seas/i.test(m[3])?' of the Seas':'')}
  }
  if(kind==='flight'){
    if(m=path.match(/\/([A-Z]{3})-([A-Z]{3})(?:\/|$)/)){d.from=m[1];d.to=m[2]}
    else{d.from=get('origin','originairportcode','from','origincity').slice(0,40);d.to=get('destination','destinationairportcode','to','destinationcity').slice(0,40)}
  }
  if(kind==='activity'&&(m=path.match(/\/shore-excursions?\/([^/]+)(?:\/([^/]+))?/i))){d.place=words(m[1]);d.name=m[2]?words(m[2].replace(/--/g,' and ').replace(/-\d{4,}$/,'')):''}
  if(site?.[1]==='Booking.com'&&(m=path.match(/\/hotel\/[a-z]{2}\/([^/.]+)/i)))d.name=words(m[1]);
  if(site?.[1]==='Viator'&&(m=path.match(/\/tours\/([^/]+)\/([^/]+)/i))){d.place=words(m[1]);d.name=words(m[2])}
  if(kind==='stay'||kind==='car'){const g=+get('adults','groupadults','numadults','guests','numguests');if(g>0&&g<60)d.guests=g}
  if(d.start)got.push(d.end?'the dates':'the date');if(d.name)got.push(kind==='cruise'?'the ship':'the name');if(d.from)got.push(kind==='cruise'?'the port':'the route');if(d.place)got.push('the place');if(d.guests)got.push('the number of guests');
  return{kind,data:d,got}}
// Every web address in some pasted text, so share messages and lists both work.
const findLinks=s=>[...new Set((String(s).match(/https?:\/\/[^\s<>"]+/gi)||[]).map(x=>{try{return new URL(x.replace(/[),.;]+$/,'')).href}catch{return''}}).filter(Boolean))];
// Adds one link's details to a booking. Empty fields are filled. A different value is kept beside the current one for the person to choose.
const FIELDS=['name','from','to','place','start','end','startTime','guests'],same=(f,a,b)=>{if(f==='start'||f==='end'||f==='guests')return String(a)===String(b);a=plain(a);b=plain(b);return a.includes(b)||b.includes(a)};
function mergeLink(d,from,add,site,first){
  const clash=[];
  for(const f of FIELDS){const v=add[f];if(!v)continue;if(!d[f]){d[f]=v;from[f]=site}else if(!same(f,d[f],v))clash.push({f,mine:d[f],by:from[f]||first,theirs:v,site})}
  for(const f of['provider','sub'])if(!d[f]&&add[f])d[f]=add[f];
  return clash}
// Pictures worth showing: no badges, menu art or second sizes of the same photo.
const goodPics=(a,n)=>{const seen=new Set();return(a||[]).filter(u=>{if(typeof u!=='string'||!/^https:\/\//.test(u)||/emoji|logo|favicon|[-_]nav[-_]|banner-|badge|enrollment|facebook|instagram|png-alpha|ship-meetups|_250x147|\.svg/i.test(u))return false;const k=u.split('?')[0];return!seen.has(k)&&seen.add(k)}).slice(0,n)};
const isPlan=u=>/[-_]fl\.\w+$|schematic|floor-?plan/i.test(u.split('?')[0]);
// The importer's plan, cut down to what the review screen shows. The live site will use this same function.
const clock12=s=>{const m=/^(\d{1,2}):(\d{2})/.exec(s||'');return m?(m[1]%12||12)+':'+m[2]+(m[1]>=12?' PM':' AM'):''};
const portName=s=>String(s||'').replace(/[®™]/g,'').replace(/^RelaxAway,?\s*/i,'').trim();
// `one` is the same page read for a single guest: a person alone in a room pays its amounts.
function fromPlan(p,url,at,one){
  const ID={Interior:'in',Oceanview:'ov',Balcony:'ba',Suite:'su'},each=x=>x?.basis==='per_person'&&x.currency==='USD'?x.amount_cents:null;
  // One plain offer per type fills the four standard rooms. Every other named room is offered separately.
  const all=p.kind==='cruise'?p.rooms||[]:[],plain=r=>ID[r.category]&&(r.assigned===true||/^\w+ stateroom$/i.test(r.name||'')),base=all.filter((r,i)=>plain(r)&&all.findIndex(x=>plain(x)&&x.category===r.category)===i);
  const priced=all.some(r=>r.price),taxed=all.filter(r=>r.price).map(r=>r.price.taxes_included),range=x=>x?.min?(x.max&&x.max!==x.min?x.min+' to '+x.max:x.min)+' sq ft':'';
  // Taxes count as part of a fare only when the reader confirmed the fare includes them.
  const tax=each(p.cruise?.taxes_fees),pair=r=>r.price&&r.price.occupancy!==2&&r.guest_fares?.length>1?r.guest_fares[0]:each(r.price),lone=r=>{const s=(one?.rooms||[]).find(x=>x.name===r.name&&x.category===r.category),g=s?.guest_costs;return g?.length===1&&s.total?.guests===1?{price:s.total.amount_cents,tax:g[0].taxes_fees,fees:g[0].cruise_fees??null,ins:g[0].insurance??null}:null};
  const bill=r=>({price:pair(r),tax:r.guest_costs?.[0]?.taxes_fees??(tax&&r.price?.taxes_included===true?tax:null),fees:r.guest_costs?.[0]?.cruise_fees??null,tips:each(r.gratuities),ins:each(r.insurance)??each(p.cruise?.insurance),dep:r.deposit?.currency==='USD'?r.deposit.amount_cents:null,solo:lone(r)});
  const USD=x=>x?.currency==='USD'?x.amount_cents:null,web=u=>/^https:\/\//.test(u||'');
  return{url,at,refused:!!p.blocked,note:p.blocked?String(p.warning||'').slice(0,300):'',untaxed:priced&&taxed.length>0&&taxed.every(x=>x===false)&&!p.cruise?.taxes_fees,
    sailings:p.start_date?[]:(p.cruise?.sailings||[]).filter(s=>isoDate(s.start_date)&&web(s.url)).slice(0,80).map(s=>({start:s.start_date,end:isoDate(s.end_date),price:USD(s.from_price),url:s.url})),
    choices:(p.cruise?.choices||[]).filter(c=>web(c.url)).slice(0,30).map(c=>({name:String(c.name||c.ship||'Cruise'),ship:c.ship||'',nights:+c.nights||0,from:portName(c.departure_port),price:USD(c.from_price),url:c.url})),kind:p.kind,provider:p.provider||'',name:p.cruise?.ship||p.name||'',place:p.place||'',from:portName(p.cruise?.departure_port).replace(/,\s*[A-Z]{2}$/,''),price:p.kind!=='cruise'&&p.price?.currency==='USD'?{amount:p.price.amount_cents,basis:p.price.basis||(p.kind==='activity'||p.kind==='flight'?'per_person':'total')}:null,start:p.start_date||'',end:p.end_date||'',startTime:clock12(p.start_time),desc:p.kind==='stay'||p.kind==='activity'?String(p.description||'').trim().slice(0,1200):'',pics:goodPics(p.kind==='cruise'?[...(p.images||[]).filter(u=>/\/Ships\//.test(u)),...(p.images||[])]:p.images,8),
    rooms:base.filter(r=>r.price||r.sold_out).map(r=>({id:ID[r.category],...bill(r),soldOut:!!r.sold_out,pics:goodPics(r.images,5)})),
    more:all.filter(r=>!base.includes(r)&&r.name&&r.sold_out!==true&&(!priced||r.price)).map(r=>({id:('n_'+r.name.toLowerCase().replace(/[^a-z0-9]+/g,'_')).slice(0,40),name:r.name+(base.some(b=>b.assigned&&b.category===r.category)&&/^(interior|ocean ?view|balcony|suite)$/i.test(r.name)?', you choose the cabin':''),type:r.category==='Oceanview'?'Ocean view':r.category||'Other rooms',...bill(r),pics:goodPics(r.images,5),about:[range(r.size_sqft),+r.capacity&&'sleeps '+ +r.capacity].filter(Boolean).join(', ').replace(/^s/,'S')})).filter((r,i,a)=>a.findIndex(x=>x.id===r.id)===i),
    taxed:!!taxed.length&&taxed.every(x=>x===true),due:p.final_payment_date||'',tips:each(all.find(r=>r.gratuities)?.gratuities),deposit:p.kind==='cruise'&&p.deposit?.currency==='USD'?p.deposit.amount_cents:null,
    days:(p.itinerary||[]).filter(d=>d.date).map(d=>/\bat sea\b/i.test(d.place)?{date:d.date,place:'',note:'At sea',arrive:'',depart:''}:{date:d.date,place:portName(d.place),note:'',arrive:clock12(d.arrive),depart:clock12(d.depart),pics:goodPics(d.images,4)}),
    exc:(p.excursions||[]).map(e=>({name:portName(e.name),port:portName(e.port),date:e.date||'',dur:e.duration||'',price:each(e.price),url:e.url||'',desc:String(e.details||e.description||'').trim().slice(0,3000),level:e.activity_level||'',kid:each(e.child_price),pics:goodPics(e.images,3)})),
    totals:Object.fromEntries((p.cruise?.excursion_ports||[]).map(x=>[portName(x.port),x.total]))}}
// Two addresses for the same page and dates count as one.
const readKey=u=>{try{const x=new URL(u),s=[...x.searchParams].find(([k])=>/^saildate$/i.test(k));return x.hostname.replace(/^www\./,'')+x.pathname.replace(/\/$/,'').toLowerCase()+(s?'?'+s[1]:x.search)}catch{return u}};
if(typeof module!=='undefined')module.exports={fromPlan,parseLink,isoDate,findLinks};
