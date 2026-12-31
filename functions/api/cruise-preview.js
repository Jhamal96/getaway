import {groupPlans,mergePlans} from '../../shared/merge-plans.js';
import {readCruiseLine,offLimits} from '../lib/cruise-lines.js';
import {hostAllowed,buildPlan,linkKind,money,priceText} from '../lib/trip-plan.js';
const NOT_A_LINK='That is not a public web address. Paste the link to the page, starting with https://.';
// Any public website may be read; it is always fetched over https.
function safe(raw){let u;try{const s=String(raw).trim();u=new URL(/^[a-z][a-z0-9+.-]*:/i.test(s)?s.replace(/^http:/i,'https:'):'https://'+s)}catch{throw Error(NOT_A_LINK)}const h=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||!hostAllowed(h))throw Error(NOT_A_LINK);return u}
function clean(s){return String(s||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim()}
function meta(html,key){for(const tag of html.match(/<meta\b[^>]*>/gi)||[]){if(!new RegExp('(?:property|name)\\s*=\\s*["\\x27]'+key.replace(/[.*+?^$()|[\]{}]/g,'\\$&')+'["\\x27]','i').test(tag))continue;return clean(tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean)||'')}return ''}
function attr(tag,name){const m=tag.match(new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'));return m?clean(m[1]??m[2]??m[3]??''):''}
function photoUrl(raw,base){try{const u=new URL(raw,base);if(u.protocol!=='https:'||u.username||u.password||(u.port&&u.port!=='443')||/\.(?:svg|gif|ico)$/i.test(u.pathname)||/(?:^|[\/_.-])(?:logo|icon|sprite|pixel|spacer|tracking|placeholder|blank|avatar)(?:[\/_.-]|$)/i.test(u.pathname))return null;return u.href}catch{return null}}
function imageTags(html,base){const out=[];for(const m of html.matchAll(/<img\b[^>]*>/gi)){const tag=m[0],alt=attr(tag,'alt')||attr(tag,'title');if(/\b(?:logo|icon|placeholder|tracking pixel)\b/i.test(alt))continue;const sets=(attr(tag,'data-srcset')||attr(tag,'srcset')).split(',').map(x=>x.trim().split(/\s+/)[0]).filter(Boolean);const candidates=[attr(tag,'data-original'),attr(tag,'data-lazy-src'),attr(tag,'data-src'),...sets.reverse(),attr(tag,'src')];const url=candidates.map(x=>x&&photoUrl(x,base)).find(Boolean);if(url&&!out.some(x=>x.url===url))out.push({url,alt});if(out.length>=60)break}return out}
function urls(html,base,overview=false){const out=imageTags(html,base).map(x=>x.url);if(overview)for(const key of ['og:image','twitter:image']){const v=meta(html,key);if(/^https:\/\//.test(v)){const url=photoUrl(v,base);if(url)out.unshift(url)}}return [...new Set(out)].slice(0,16)}
const cabinPatterns=[['Interior',/\b(?:interior|inside)\s+(?:staterooms?|cabins?|rooms?)\b/i],['Oceanview',/\b(?:ocean[\s-]?view|oceanview)\s+(?:staterooms?|cabins?|rooms?)\b/i],['Balcony',/\b(?:balcony|veranda|verandah)\s+(?:staterooms?|cabins?|rooms?)\b/i],['Suite',/\b(?:(?:mini|junior|grand|penthouse|owner.s)\s*[- ]?\s*)?suites?\b/i]];
const hotelPatterns=[['Standard',/\b(?:standard|classic|basic)\s+rooms?\b/i],['Deluxe',/\bdeluxe\s+(?:king|queen|double|twin|guest)?\s*rooms?\b/i],['King',/\b(?:king|king-size)\s+(?:guest\s+)?rooms?\b/i],['Queen',/\b(?:queen|queen-size|two queen)\s+(?:guest\s+)?rooms?\b/i],['Double / twin',/\b(?:double|twin)\s+(?:guest\s+)?rooms?\b/i],['Family',/\bfamily\s+rooms?\b/i],['Accessible',/\baccessible\s+(?:guest\s+)?rooms?\b/i],['Suite',/\b(?:(?:junior|executive|presidential|penthouse)\s+)?suites?\b/i]];
function extractRooms(html,base,kind){
 const patterns=kind==='cabin'?cabinPatterns:hotelPatterns;
 const visible=html.replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const found=new Map();
 function record(category,name,description,photos){const key=category+'|'+name.toLowerCase().replace(/\s+/g,' ').trim();const previous=found.get(key);const images=[...new Set([...(previous?.images||[]),...photos])].slice(0,6);found.set(key,{category,cabin_name:name,description:previous?.description||description||'Mentioned on linked page; verify room details with the provider.',image_url:images[0]||null,images,source_url:base})}
 // Unlabeled images are accepted only from a small content block describing one room type.
 for(const m of visible.matchAll(/<(article|li|tr|figure|section)\b[^>]*>([\s\S]*?)<\/\1>/gi)){const description=clean(m[2]);if(description.length<3||description.length>1000)continue;const hits=patterns.map(([k,re])=>[k,description.match(re)]).filter(x=>x[1]);if(hits.length!==1)continue;const [category,match]=hits[0];const photos=imageTags(m[2],base).filter(x=>x.alt?patterns.some(([k,re])=>k===category&&re.test(x.alt)):true).map(x=>x.url);record(category,match[0],description.slice(0,600),photos)}
 // Explicit source alt text can associate photos outside a structured card.
 for(const photo of imageTags(visible,base)){const hits=patterns.map(([k,re])=>[k,photo.alt.match(re)]).filter(x=>x[1]);if(hits.length===1){const [category,match]=hits[0];record(category,match[0],'Room photo labeled by the source webpage.',[photo.url])}}
 const all=clean(visible);for(const [category,re] of patterns){const match=all.match(re);if(match&&!Array.from(found.values()).some(x=>x.category===category))record(category,match[0],'Mentioned on linked page; verify exact room category with the provider.',[])}
 return Array.from(found.values()).sort((a,b)=>Number(!!b.image_url)-Number(!!a.image_url)).slice(0,32)
}

function cabinSubtype(name){const n=clean(name);if(n.length<3||n.length>100||/\b(?:choose|select|view all|learn more|from|starting at|available|accommodations|staterooms|cabins|explore|book|find|compare|this|your|our|ship|deck)\b/i.test(n))return null;const category=/\bsuite\b/i.test(n)?'Suite':/\b(?:balcony|veranda|verandah)\b/i.test(n)?'Balcony':/\b(?:ocean[\s-]?view|porthole)\b/i.test(n)?'Oceanview':/\b(?:interior|inside)\b/i.test(n)?'Interior':null;return category?{category,name:n}:null}
function cabinPrice(text){const m=text.match(/(?:USD\s*)?\$\s*([0-9][0-9,]*(?:\.\d{2})?)\s*(?:USD\s*)?(?:\/\s*(?:person|guest|pp)|per\s+(?:person|guest)|pp\b)/i);if(!m)return null;const amount=Number(m[1].replace(/,/g,''));return Number.isFinite(amount)&&amount>0?{amount,currency:'USD',basis:'per person',status:'Published estimate — verify for selected sailing'}:null}
export function extractCabinSubtypes(html,source,catalog=false){
 const visible=html.replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' '),heads=[...visible.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)],found=new Map();
 const put=(type,fragment)=>{const desc=clean(fragment).slice(0,1200),photos=imageTags(fragment,source).filter(p=>!p.alt||cabinSubtype(p.alt)?.name.toLowerCase()===type.name.toLowerCase()).map(p=>p.url).slice(0,6),price=catalog?null:cabinPrice(desc),capacity=desc.match(/\b(?:sleeps?|accommodates?|up to)\s+(\d{1,2})\s+(?:guests?|people|persons?)\b/i)?.[1];const key=type.name.toLowerCase();const old=found.get(key);const images=[...new Set([...(old?.images||[]),...photos])].slice(0,6);found.set(key,{category:type.category,cabin_name:type.name,description:old?.description||desc||type.name,images,image_url:images[0]||null,source_url:source,scope:catalog?'Ship accommodation catalog':'Linked page accommodation',availability:'Not confirmed for sailing',capacity:capacity?Number(capacity):old?.capacity||null,price:old?.price||price})};
 for(let i=0;i<heads.length;i++){const h=heads[i],type=cabinSubtype(h[2]);if(!type)continue;const fragment=visible.slice(h.index+h[0].length,Math.min(heads[i+1]?.index??visible.length,h.index+h[0].length+4500));put(type,fragment)}
 for(const p of imageTags(visible,source)){const type=cabinSubtype(p.alt);if(!type)continue;const old=found.get(type.name.toLowerCase());if(old){old.images=[...new Set([...old.images,p.url])].slice(0,6);old.image_url=old.images[0]}else found.set(type.name.toLowerCase(),{category:type.category,cabin_name:type.name,description:'Accommodation photo labeled by provider.',images:[p.url],image_url:p.url,source_url:source,scope:catalog?'Ship accommodation catalog':'Linked page accommodation',availability:'Not confirmed for sailing'})}
 return [...found.values()].slice(0,64)
}
// Carnival describes each ship's stateroom types on the ship's own page, named by the same word as the sailing link.
function relatedCabinCatalog(u){if(!/(^|\.)carnival\.com$/i.test(u.hostname))return null;const ship=u.pathname.match(/^\/itinerary\/[^/]+\/[^/]+\/([a-z0-9-]+)\//i)?.[1];return ship?'https://www.carnival.com/cruise-ships/carnival-'+ship.toLowerCase():null}
const ENTITIES={reg:'®',trade:'™',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',eacute:'é',ntilde:'ñ',ndash:'–',mdash:'—',hellip:'…',nbsp:' '};
export function shipStaterooms(html,source){
 const out=[];
 for(const m of html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)){
  const heading=clean(m[1].match(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]>/i)?.[1]);
  if(!/^(?:.{3,60}\s)?(?:staterooms|suites)$/i.test(heading))continue;
  const plain={'interior staterooms':'Interior','ocean view staterooms':'Oceanview','balcony staterooms':'Balcony',suites:'Suite'}[heading.toLowerCase()];
  const description=clean(m[1].match(/<p\b[^>]*description[^>]*>([\s\S]*?)<\/p>/i)?.[1]).replace(/&([a-z]+);/gi,(x,k)=>ENTITIES[k.toLowerCase()]||x).replace(/\s+([®™,.])/g,'$1').slice(0,500);
  if(!description)continue;
  const images=[...new Set([photoUrl(m[1].match(/background-image:\s*url\(\s*['"]?([^'")]+)/i)?.[1]||'x.gif',source),...imageTags(m[1],source).map(x=>x.url)].filter(Boolean))].slice(0,6);
  out.push({category:plain||'Themed',cabin_name:plain?plain+' stateroom':heading,description,images,image_url:images[0]||null,source_url:source,scope:'Ship accommodation catalog',availability:'Not confirmed for sailing',capacity:null,price:null})}
 if(out.length)return out;
 // Other ship pages use a slider: each named room has photos, a floor plan, then a caption.
 const slides=[...html.matchAll(/<div\b[^>]*\btitle="([^"]{5,140})"[^>]*background-image:\s*url\(\s*['"]?([^'")]+)[^>]*>/gi)],ship=source.split('/').pop().replace(/-/g,' ');
 for(const [i,m] of slides.entries()){
  let name=clean(m[1]).replace(/\s*floor\s?plan$/i,'');if(name.toLowerCase().startsWith(ship+' '))name=name.slice(ship.length+1);
  const category=/\bsuite\b/i.test(name)?'Suite':/\bbalcony\b/i.test(name)?'Balcony':/\bocean[\s-]?view\b/i.test(name)?'Oceanview':/\binterior\b/i.test(name)?'Interior':null;if(!category)continue;
  if(/^(?:interior|ocean[\s-]?view|balcony|suite)(?: stateroom)?$/i.test(name))name=category+' stateroom';
  const url=photoUrl(m[2],source);let room=out.find(x=>x.cabin_name===name);
  if(!room){room={category,cabin_name:name,description:'',images:[],image_url:null,source_url:source,scope:'Ship accommodation catalog',availability:'Not confirmed for sailing',capacity:null,price:null};out.push(room)}
  if(url&&!room.images.includes(url)&&room.images.length<6)room.images.push(url);room.image_url=room.images[0]||null;
  const after=html.slice(m.index+m[0].length,slides[i+1]?.index??m.index+m[0].length+3000);
  room.description||=clean(after.match(/<span\b[^>]*class="caption"[^>]*>([\s\S]*?)<\/span>/i)?.[1]).replace(/&([a-z]+);/gi,(x,k)=>ENTITIES[k.toLowerCase()]||x).slice(0,500);
 }
 return out}
async function readCabinCatalog(url,signal,web){if(!url)return [];try{const response=await web.fetch(url,{redirect:'manual',signal,headers:{Accept:'text/html','User-Agent':'GetawayCrewPreview/1.0'}});if(!response.ok||!response.headers.get('content-type')?.includes('text/html'))return [];const reader=response.body?.getReader();if(!reader)return [];const decoder=new TextDecoder();let bytes=0,html='';try{while(bytes<1500000){const n=await reader.read();if(n.done)break;const chunk=n.value.subarray(0,1500000-bytes);bytes+=chunk.length;html+=decoder.decode(chunk,{stream:true})}html+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}const tiles=shipStaterooms(html,url);return tiles.length?tiles:extractCabinSubtypes(html,url,true)}catch{return []}}
function combineCabins(...groups){const out=new Map();for(const group of groups)for(const item of group){const key=item.cabin_name.toLowerCase().replace(/\s+/g,' ').trim(),old=out.get(key);if(!old){out.set(key,item);continue}const images=[...new Set([...(old.images||[]),...(item.images||[])])].slice(0,6);out.set(key,{...item,...old,images,image_url:images[0]||null,description:old.description?.length>=item.description?.length?old.description:item.description,price:old.price||item.price||null})}return [...out.values()].slice(0,80)}

function structured(html){const out=[];for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){try{out.push(JSON.parse(m[1]))}catch{}if(out.length>=15)break}return out}

function sailingSelection(source){try{const u=new URL(source);if(!/(^|\.)carnival\.com$/i.test(u.hostname))return null;const m=(u.searchParams.get('sailDate')||'').match(/^(\d{2})(\d{2})(\d{4})$/);let date=null;if(m){const value=m[3]+'-'+m[1]+'-'+m[2];const d=new Date(value+'T00:00:00Z');if(Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value)date=value}const guests=Number(u.searchParams.get('numGuests'));const categories={IS:'Interior',OV:'Ocean View',BL:'Balcony',ST:'Suite'};return {departure_date:date,guests:Number.isInteger(guests)&&guests>0&&guests<=30?guests:null,selected_room:categories[u.searchParams.get('roomType')]||null,currency:/^[A-Z]{3}$/.test(u.searchParams.get('currency')||'')?u.searchParams.get('currency'):null,price_status:'Unverified — booking components may load dynamically'}}catch{return null}}
function itineraryDays(html,source){
 const visible=html.replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const heads=[...visible.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)];
 const photos=imageTags(visible,source);const rows=[];const selection=sailingSelection(source);
 const normalize=x=>clean(x).toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
 for(let i=0;i<heads.length;i++){const h=heads[i];const match=clean(h[2]).match(/^Day\s+(\d{1,2})\s*[:–—-]\s*(.+)$/i);if(!match)continue;const day=Number(match[1]),destination=match[2].trim();if(day<1||day>60||destination.length>150||/^ship meetups$/i.test(destination))continue;
 const following=visible.slice(h.index+h[0].length,Math.min(heads[i+1]?.index??visible.length,h.index+h[0].length+6500));const text=clean(following);
 const time=text.match(/\b(?:Departs?|Arrives?)\s+at\s+\d{1,2}:\d{2}\s*(?:AM|PM)\b|\b\d{1,2}:\d{2}\s*(?:AM|PM)\s*[-–—]\s*\d{1,2}:\d{2}\s*(?:AM|PM)\b/i)?.[0]||'';
 const port=normalize(destination).replace(/^relaxaway /,'');const relevant=port.length>3&&!/fun day at sea|ship meetups/.test(port)?photos.filter(p=>normalize(p.alt).includes(port)).map(p=>p.url):[];
 // Match explicit destination alt labels, or a single image immediately before the heading within the same content fragment.
 const preceding=visible.slice(Math.max(heads[i-1]?.index+heads[i-1]?.[0].length||0,h.index-1800),h.index);
 const adjacent=imageTags(preceding,source).slice(-1).filter(p=>/fun day at sea|ship meetups/i.test(destination)?/at sea|casino|ship meetup/i.test(p.alt):normalize(p.alt).includes(port)).map(p=>p.url);
 const images=[...new Set([...adjacent,...relevant])].slice(0,6);let date=null;if(selection?.departure_date){const d=new Date(selection.departure_date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+day-1);date=d.toISOString().slice(0,10)}
 const description='Day '+day+': '+destination+(time?' · '+time:'');if(rows.some(x=>x.description===description))continue;rows.push({day,date,destination,time,description,images,fee:'Pricing not confirmed',source_url:source});
 }return rows.sort((a,b)=>a.day-b.day).slice(0,60)
}

function extractSections(html,source){
 const result={itinerary:[],excursion:[],dining:[],onboard:[]}, details={itinerary:[],excursion:[],dining:[],onboard:[]};
 const categories=[['itinerary',/\b(?:day\s*\d+|ports? of call|cruise itinerary|at sea|departure port|arrival port|sailing itinerary)\b/i],['excursion',/\b(?:shore excursions?|excursions?|snorkeling|shore tours?|port adventure)\b/i],['dining',/\b(?:onboard dining|specialty dining|main dining|restaurants?|dining package|buffet)\b/i],['onboard',/\b(?:onboard activit\w*|onboard entertainment|water slides?|spa|live shows?|kids club|theater)\b/i]];
 const visible=html.replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 function add(kind,description,images=[]){
  if(description.length<8||description.length>1200)return;const existing=details[kind].find(x=>x.description===description);if(existing){existing.images=[...new Set([...existing.images,...images])].slice(0,6);return}if(result[kind].length>=24)return;
  const paid=/\b(?:not included|not complimentary|additional (?:fee|charge|cost)|extra (?:fee|charge|cost)|for a fee|charges apply|at an additional cost)\b/i.test(description.replace(/\b(?:no additional (?:fee|charge|cost)|at no extra cost)\b/gi,''));
  const included=/\b(?:included in (?:the |your )?(?:cruise fare|fare|price|room rate)|complimentary|no additional (?:fee|charge|cost)|at no extra cost)\b/i.test(description.replace(/\bnot (?:included|complimentary)\b/gi,''));
  const fee=paid&&!included?'Additional fee':included&&!paid?'Included':'Pricing not confirmed';
  result[kind].push(description);details[kind].push({description,fee,images,source_url:source});
 }
 for(const m of visible.matchAll(/<(article|li|tr|figure|section)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
  const description=clean(m[2]);const matches=categories.filter(([k,re])=>re.test(description));
  if(matches.length===1)add(matches[0][0],description,urls(m[2],source).slice(0,4));
 }
 let section=null;
 for(const m of visible.matchAll(/<(h[1-6]|p|li|tr)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
  const description=clean(m[2]);const matches=categories.filter(([k,re])=>re.test(description));
  if(/^h/.test(m[1])){section=matches.length===1?matches[0][0]:null;continue}
  const kind=matches.length===1?matches[0][0]:matches.length===0?section:null;
  if(kind)add(kind,description,urls(m[2],source).slice(0,4));
 }
 const days=itineraryDays(html,source);if(days.length){result.itinerary=days.map(x=>x.description);details.itinerary=days}return {sections:result,section_details:details,itinerary_days:days};
}
// Pages that answer "200 OK" but only hold a bot check are refusals, not trip details.
const REFUSED=/^(?:access denied|just a moment|pardon our interruption|attention required|are you a (?:human|robot)|robot or human|security check|bot or not\??$|\{\{managed-challenge|challenge validation|request unsuccessful)|unusual traffic|verify (?:that )?you are (?:a )?human/i;
async function readPage(start,signal,web){
 let u=start;
 for(let i=0;i<4;i++){
  const response=await web.fetch(u.href,{redirect:'manual',signal,headers:{Accept:'text/html','User-Agent':'GetawayCrewPreview/1.0'}});
  if(response.status>=300&&response.status<400){const loc=response.headers.get('location');if(!loc)return {url:u,html:null,status:response.status};u=safe(new URL(loc,u).href);if(offLimits(u)||/(^|\.)queue-it\.net$/.test(u.hostname))return {url:u,html:null,status:response.status};continue}
  if(!response.ok||response.status===202||!response.headers.get('content-type')?.includes('text/html')){await response.body?.cancel().catch(()=>{});return {url:u,html:null,status:response.status}}
  const reader=response.body?.getReader();if(!reader)return {url:u,html:null,status:response.status};
  const decoder=new TextDecoder();let bytes=0,html='';
  try{while(bytes<MAX_PAGE){const n=await reader.read();if(n.done)break;const chunk=n.value.subarray(0,MAX_PAGE-bytes);bytes+=chunk.length;html+=decoder.decode(chunk,{stream:true})}html+=decoder.decode()}finally{await reader.cancel().catch(()=>{})}
  const title=clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  return {url:u,html:REFUSED.test(title)?null:html,status:response.status}
 }
 return {url:u,html:null,status:310}
}
const MAX_PAGE=3000000;
// Bookable outings: a named heading whose own block of text carries a price.
export function excursionCards(html,source){
 const visible=html.replace(/<(script|style|nav|footer|header)\b[^>]*>[\s\S]*?<\/\1>/gi,' '),heads=[...visible.matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)],out=[];
 for(let i=0;i<heads.length&&out.length<40;i++){const h=heads[i],name=clean(h[2]);if(name.length<4||name.length>140)continue;
  const fragment=visible.slice(h.index+h[0].length,Math.min(heads[i+1]?.index??visible.length,h.index+h[0].length+4000)),body=clean(fragment),price=priceText(body);
  if(!price||out.some(x=>x.name===name))continue;
  const duration=body.match(/\b\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:hours?|hrs?|minutes?|mins?)\b/i)?.[0]||null;
  out.push({name,port:null,date:null,duration,description:body.slice(0,300)||null,price,images:urls(fragment,source).slice(0,3),url:source})
 }return out
}
// The current review screen reads cabins and excursions in its own older shape.
const dollars=p=>new Intl.NumberFormat('en-US',{style:'currency',currency:p.currency}).format(p.amount_cents/100);
function lineCabins(line,source){return (line?.rooms||[]).map(r=>({category:r.category,cabin_name:r.name,description:[r.sold_out?'Sold out on this sailing when checked.':r.price?'Price for this sailing when checked.':'',r.description].filter(Boolean).join(' '),images:r.images,image_url:r.images[0]||null,source_url:source,scope:r.price||r.sold_out?'Selected sailing':'Ship accommodation catalog',availability:r.sold_out?'Sold out when checked':r.price?'Available when checked':r.available===false?'Not offered for this sailing when checked':'Not confirmed for sailing',capacity:r.capacity||null,price:r.price?{amount:r.price.amount_cents/100,currency:r.price.currency,basis:'per person',status:'Published estimate — verify for selected sailing'}:null}))}
function lineExcursions(all,line){if(!line?.excursions.length)return all;const items=line.excursions.slice(0,60).map(x=>({description:x.port+': '+x.name+(x.price?' · from '+dollars(x.price)+' per person':'')+(x.duration?' · '+x.duration:''),fee:x.price?'Additional fee':'Pricing not confirmed',images:x.images,source_url:x.url}));return {...all,sections:{...all.sections,excursion:items.map(x=>x.description)},section_details:{...all.section_details,excursion:items}}}
const untaxed=(line,plan)=>line?.rooms?.some(r=>r.price?.taxes_included===false)?' '+plan.provider+"'s fares leave out taxes, fees and port expenses.":'';
export function readTrip(page,catalog=[],catalogUrl=null,line=null){
 const {url:u,html}=page,href=u.href;
 if(!html){const plan=buildPlan(href,line?{line,cabins:catalog}:null),gone=page.status===404||page.status===410;plan.not_found=gone;return {source_url:href,domain:u.hostname,title:plan.name||plan.provider,description:'',ship:plan.cruise?.ship||'',sailing_selection:sailingSelection(href),images:[],cabins:combineCabins(lineCabins(line,href),catalog),cabin_catalog_url:null,rooms:[],sections:{itinerary:[],excursion:[],dining:[],onboard:[]},section_details:{itinerary:[],excursion:[],dining:[],onboard:[]},itinerary_days:[],structured_data:[],plan,fetched_at:new Date().toISOString(),warning:line?'Details come from '+plan.provider+"'s public ship and sailing data."+untaxed(line,plan):plan.provider+(gone?' says this page no longer exists.':' did not let us read this page.')+' Only details written in the link were used; add the rest by hand.'}}
 const title=meta(html,'og:title')||clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1])||u.hostname;
 const description=meta(html,'og:description')||meta(html,'description');
 const jsonld=structured(html),kind=linkKind(href),amount=meta(html,'product:price:amount')||meta(html,'og:price:amount');
 const shipHeading=clean(html.match(/<h[1-6]\b[^>]*>\s*Get to Know\s+([^<]+)<\/h[1-6]>/i)?.[1]);
 const ship=shipHeading||(title+' '+description).match(/(?:aboard|on board|ship[: ]+)([A-Za-z][A-Za-z0-9 &'\-]{3,65})/i)?.[1]?.trim()||'';
 const cabins=line?.has_ship_rooms?[]:combineCabins(extractCabinSubtypes(html,href),catalog,extractRooms(html,href,'cabin')),rooms=extractRooms(html,href,'hotel'),images=urls(html,href,true),sections=lineExcursions(extractSections(html,href),line);
 const plan=buildPlan(href,{title,description,ship,images,cabins,hotelRooms:rooms,days:sections.itinerary_days,excursions:kind==='activity'?excursionCards(html,href):[],ld:jsonld,line,metaPrice:amount?money(amount,meta(html,'product:price:currency')||meta(html,'og:price:currency')):null,text:clean(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' '))});
 return {source_url:href,domain:u.hostname,title:title.slice(0,160),description:description.slice(0,600),ship:ship||plan.cruise?.ship||'',sailing_selection:sailingSelection(href),images,cabins:combineCabins(lineCabins(line,href),cabins),cabin_catalog_url:catalogUrl,rooms,...sections,structured_data:jsonld.slice(0,4),plan,fetched_at:new Date().toISOString(),warning:'Only information visible on the linked public page is extracted. Missing cabins, ports, dates or prices are not inferred.'+untaxed(line,plan)}
}
const KEY='sb_publishable_36ZFrrvF0SALg27Pg2RKBA_U59eJTF-';
export async function onRequestPost({request}){try{
 const token=(request.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');if(!token)return Response.json({error:'Sign in first.'},{status:401});
 const auth=await fetch('https://mgehamvbkugwctdcmqcp.supabase.co/auth/v1/user',{headers:{apikey:KEY,Authorization:'Bearer '+token}});if(!auth.ok)return Response.json({error:'Your session expired. Sign in again.'},{status:401});
 const body=await request.text();if(body.length>16000)throw Error('Link request too large.');
 const ask=JSON.parse(body);
 if(!Array.isArray(ask.urls)){if(typeof ask.url!=='string'||ask.url.length>3000)throw Error('Enter one travel link.');return Response.json(await readSource(ask.url,outgoing()))}
 const urls=[...new Set(ask.urls.map(x=>String(x).trim()).filter(Boolean))];
 if(!urls.length||urls.length>MAX_LINKS||urls.some(x=>x.length>3000))throw Error('Enter 1 to '+MAX_LINKS+' travel links.');
 // One bad link must not lose what the others returned.
 const web=outgoing();
 const results=await Promise.all(urls.map(url=>readSource(url,web).then(data=>({url,data}),e=>({url,error:e?.message||'Unable to read this link.'}))));
 const plans=results.filter(x=>x.data).map(x=>x.data.plan);
 return Response.json({plans:!plans.length?[]:ask.combine===true?[mergePlans(plans)]:groupPlans(plans),sources:results.map(({url,data,error})=>({requested_url:url,source_url:data?.source_url||null,provider:data?.plan.provider||null,kind:data?.plan.kind||null,blocked:!!data?.plan.blocked,not_found:!!data?.plan.not_found,error:error||null,warning:data?.warning||null,fetched_at:data?.fetched_at||null}))})
}catch(e){return Response.json({error:e?.message||'Unable to preview link.'},{status:400})}}
const MAX_LINKS=6;
// Cloudflare allows 50 outgoing requests per call and one went to the sign-in check. Links that need the same data share one request;
// past the limit a request fails like a refusal, so its details end up in `missing` instead of losing the whole import.
export function outgoing(limit=48){let used=0;const seen=new Map();return {
 fetch(url,options){if(++used>limit)return Promise.reject(Error('Too many requests'));return fetch(url,options)},
 once(key,load){if(!seen.has(key))seen.set(key,load());return seen.get(key)}
}}
async function readSource(raw,web){
 const start=safe(raw),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const getJson=(url,body,extra)=>web.once(url+(body?JSON.stringify(body):''),async()=>{const r=await web.fetch(url,{method:body?'POST':'GET',redirect:'manual',signal:controller.signal,headers:{Accept:'application/json','User-Agent':'GetawayCrewPreview/1.0',...(body?{'Content-Type':'application/json'}:{}),...extra},body:body?JSON.stringify(body):undefined});if(!r.ok||!r.headers.get('content-type')?.includes('json')){await r.body?.cancel().catch(()=>{});throw Object.assign(Error('No data'),{status:r.status})}return r.json()});
  const getHtml=async url=>{const page=await readPage(new URL(url),controller.signal,web);if(!page.html)throw Error('No page');return page.html};
  const refused={url:start,html:null,status:0};
  // A slow or dropped connection is treated like a refusal, so the link's own details still come through.
  const catalogUrl=relatedCabinCatalog(start);
  // The ship page is only needed when the line's own room list didn't answer.
  const lineRooms=readCruiseLine(start,getJson,getHtml).then(async line=>[line,line?.has_ship_rooms?[]:await readCabinCatalog(catalogUrl,controller.signal,web)]);
  const [page,[line,catalog]]=await Promise.all([offLimits(start)?refused:readPage(start,controller.signal,web).catch(()=>refused),lineRooms]);
  // A refusal often redirects to a bare error page; the pasted link holds more.
  if(!page.html)page.url=start;
  return readTrip(page,catalog,catalog.length?catalogUrl:null,line)
 }finally{clearTimeout(timeout)}
}
