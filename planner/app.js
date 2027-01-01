{
const $=s=>document.querySelector(s),KEY='getaway-v5';
const load=()=>{try{const s=JSON.parse(localStorage.getItem(KEY));if(s?.v===5&&Array.isArray(s.trips)&&s.people?.[HOST])return s}catch{}return SEED()};
let scale=1,S=load(),screen='home',day=null,sheet=null,F=null,size='fit',joinDone=false,lastTotal={},saved=null,editPin=null,calOff=0;
let role=null;try{role=sessionStorage.getItem(KEY+'-role')}catch{}
// 'host' is the organizer. Anyone else is the traveler whose PIN was typed.
const setRole=r=>{role=r;try{r?sessionStorage.setItem(KEY+'-role',r):sessionStorage.removeItem(KEY+'-role')}catch{}};
// The site's sign-in calls this when the organizer's account is open.
window.asHost=()=>{setRole('host');if(!S.people[S.me])S.me=HOST;door(false);paint()};
const traveler=()=>!!role&&role!=='host';
const keeper=()=>role==='host'&&S.me===HOST;
const fill=()=>{for(const k in PEOPLE)delete PEOPLE[k];Object.keys(S.people).sort((a,b)=>S.people[a].n-S.people[b].n||(a<b?-1:1)).forEach((id,i)=>PEOPLE[id]={name:S.people[id].name,n:i,tone:TONES[i%TONES.length]})};fill();
const keepLocal=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}};
const save=()=>{fill();keepLocal();store.changed()};
const mineTrips=()=>S.trips.filter(t=>t.people[S.me]).sort((a,b)=>(a.start||'9')<(b.start||'9')?-1:1);
const T=()=>S.trips.find(t=>t.id===S.trip&&t.people[S.me])||mineTrips()[0];
const me=()=>T().people[S.me];
const boss=()=>T()?.owner===S.me;
const invited=()=>!boss()&&['asked','out'].includes(me().status);
const ic=(n,l)=>`<svg class="ic" viewBox="0 0 24 24" ${l?`role="img" aria-label="${l}"`:'aria-hidden="true"'}>${ICONS[n]}</svg>`;
const KIND={cruise:['ship','Cruise'],stay:['bed-double','Place to stay'],car:['car','Car'],flight:['plane','Flight'],activity:['ticket','Activity'],other:['wallet','Something else'],fee:['wallet','Trip fee']};
const NOUN={cruise:'a cruise',stay:'a place to stay',car:'a car',flight:'a flight',activity:'an activity',other:'something else'};
const TINT={cruise:'teal',stay:'lilac',car:'sun',flight:'plum',activity:'clay',other:'ink',fee:'ink'};
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fd=(s,o={month:'short',day:'numeric'})=>s?pd(s).toLocaleDateString('en-US',o):'';
const wd=s=>fd(s,{weekday:'short',month:'short',day:'numeric'});
const range=(a,b)=>!a?'Dates not set':!b||a===b?fd(a):fd(a).split(' ')[0]===fd(b).split(' ')[0]?fd(a)+' to '+pd(b).getDate():fd(a)+' to '+fd(b);
const today=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const left=t=>t.start?daysBetween(today(),t.start):null;
// The one fact that sets a booking apart, shown large on its card.
const gist=it=>{const n=it.start&&it.end&&it.end>it.start?daysBetween(it.start,it.end):0;if(it.kind==='flight')return it.from&&it.to?it.startTime||(n?'Round trip':'One way'):'Flight';if(!it.start)return'No date yet';if(it.kind==='activity'||!n)return fd(it.start,{weekday:'short',month:'short',day:'numeric'});return it.kind==='car'?plural(n,'day'):plural(n,'night')};
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const face=(p,x='')=>`<i class="face ${who(p).tone} ${x}" title="${esc(who(p).name)}">${esc([...who(p).name][0].toUpperCase())}</i>`;
const faces=(ids,n=5)=>`<span class="faces">${ids.slice(0,n).map(p=>face(p)).join('')}${ids.length>n?`<i class="face ink">+${ids.length-n}</i>`:''}</span>`;
const photo=(n,alt='')=>n?`<img src="img/${n}.jpg" alt="${esc(alt)}">`:'';
const nameOf=p=>p===S.me?'You':who(p).name;
const people=n=>n+(n===1?' person':' people');
// Pictures from travel pages load from the travel site itself. One that will not load is dropped, and the booking falls back to its color.
const BAD=new Set(),okPics=x=>(Array.isArray(x?.pics)?x.pics:[]).filter(u=>typeof u==='string'&&/^https:\/\//.test(u)&&!BAD.has(u));
const far=(u,alt='')=>`<img data-far src="${esc(u)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
const pic=(ref,x,name,cls='')=>{const a=okPics(x);return a.length?`<button type="button" class="pic ${cls}" data-a="look" data-v="${esc(ref)}" aria-label="${a.length>1?'See '+a.length+' pictures of ':'See the picture of '}${esc(name)}">${far(a[0])}${a.length>1?`<span>${a.length}</span>`:''}</button>`:''};
const thumb=i=>photo(i.img)||(okPics(i)[0]&&far(okPics(i)[0]))||`<span class="blank ${TINT[i.kind]}">${ic(KIND[i.kind][0])}</span>`;
const btn=(a,v,label,c='',icon='')=>`<button class="btn ${c}" data-a="${a}" data-v="${esc(v)}" ${/danger/.test(c)?'data-sure':''}>${icon?ic(icon):''}<span>${label}</span></button>`;
const btnRound=(a,v,i,l)=>`<button class="round" data-a="${a}" data-v="${esc(v)}" aria-label="${l}">${ic(i)}</button>`;
const estTag='<span class="est">Estimate</span>';

// An activity nobody has added yet is only an option, so it is browsed by port and never counts as open work.
const idle=(t,i)=>i.kind==='activity'&&!sharers(t,i).length&&!joins(t,S.me,i),MANY=6;
const OPEN=new Set(),fold=(key,label,n,body,cls='')=>`<details class="fold ${cls}" data-fold="${esc(key)}" ${OPEN.has(key)?'open':''}><summary><b>${esc(label)}</b><small>${n}</small>${ic('chevron-down')}</summary>${body}</details>`;
const byPort=(key,a,row)=>[...new Set([...a].sort((x,y)=>(x.start||'9').localeCompare(y.start||'9')).map(i=>i.place||''))].map(p=>{const xs=a.filter(i=>(i.place||'')===p);return fold(key+p,p||'Anywhere',(xs[0].start?fd(xs[0].start)+', ':'')+xs.length,row(xs))}).join('');
const andList=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0]||'';
const guestNames=(t,p)=>andList(guestsOf(t,p).map(g=>g.name||'a guest'));
const sails=t=>t.items.find(i=>i.kind==='cruise');
const numberName=t=>((sails(t)?.provider||'').replace(/ cruise lines?$/i,'')||'cruise line')+' guest number';
const waits=(t,p)=>(t.people[p]?.sent||[]).filter(x=>!x.done);
const WAYS={venmo:['Venmo','Username',v=>v.replace(/^@/,''),(v,a,n)=>`https://venmo.com/${encodeURIComponent(v)}?txn=pay&amount=${a}&note=${encodeURIComponent(n)}`],cashapp:['Cash App','$Cashtag',v=>v.replace(/^\$/,''),(v,a)=>`https://cash.app/$${encodeURIComponent(v)}/${a}`],paypal:['PayPal','PayPal.Me name',v=>v.replace(/^.*paypal\.me\//i,'').replace(/^@/,''),(v,a)=>`https://paypal.me/${encodeURIComponent(v)}/${a}USD`],zelle:['Zelle','Email or phone',v=>v]};
// The organizer's own links, such as a bank's payment page. Only plain https addresses are ever shown.
const okLink=l=>{try{const u=new URL(l?.url);return u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&l.url.length<=500&&okId(l.id)&&typeof l.name==='string'}catch{return false}};
const linksToPay=t=>(Array.isArray(t.payLinks)?t.payLinks:[]).filter(okLink),siteOf=u=>new URL(u).hostname.replace(/^www\./,'');
const depWhen=d=>d?(d<today()?'was due ':'due ')+fd(d):'';
// What the cruise line's page says it asks for, per person with two in a room.
const depSaid=it=>{const a=[...new Set((it.rooms||[]).filter(r=>r.price!=null&&r.dep>0).map(r=>Math.ceil(r.dep/2)))].sort((x,y)=>x-y);return a.length?{text:a.length>1?money(a[0])+' to '+money(a.at(-1)):money(a[0]),one:a.length===1?a[0]:null}:null};
const depSet=it=>it.depRoom||it.dep!=null;
const depText=it=>!hasDep(it)?'':(it.depRoom?(depSaid(it)?.text||'')+' each, by room':money(it.dep)+(it.kind==='cruise'||it.price?.basis==='per_person'?' each':' in total'))+(it.depDue?', '+depWhen(it.depDue):'');
const oweDep=t=>inIds(t).filter(p=>p!==t.owner&&depositLeft(t,p)>0);
const howPaid=k=>WAYS[k]?'by '+WAYS[k][0]:'';
function todos(t){
  const o=[];
  for(const p of folk(t))for(const x of waits(t,p))o.push(['person',p,who(p).name+' says they paid '+money(x.amount)]);
  for(const it of t.items){
    if(idle(t,it))continue;
    if(it.kind==='cruise'&&!depSet(it)&&depSaid(it))o.push(['dep',it.id,(it.provider||'The cruise line')+' asks for a deposit']);
    if(it.kind==='cruise'&&!it.finalDue)o.push(['item',it.id,'Add the final payment date']);
    if(it.kind==='cruise'?it.rooms.every(r=>r.price==null):itemTotal(it)==null)o.push(['item',it.id,(it.kind==='cruise'?'Add the fares for ':'Add a price for ')+it.name]);
    else if(it.untaxed&&!it.taxes)o.push(['item',it.id,'Add the taxes for '+it.name]);
    else if(!it.confirmed)o.push(['item',it.id,'Confirm the price of '+it.name]);
  }
  for(const it of t.items)if(unread(it))o.unshift(['page',it.id,'Add what the page says about '+it.name]);
  if(!t.start)o.unshift(['editTrip','','Add the trip dates']);
  if(!t.items.length)o.push(['add','','Add the first booking']);
  if(Object.keys(t.people).length<2)o.push(['go','crew','Add who is coming']);
  else if(t.items.length&&!hasWays(t))o.push(['payWays','','Add how people pay you']);
  {const a=oweDep(t);if(a.length)o.push(a.length===1?['person',a[0],who(a[0]).name+' still owes '+money(depositLeft(t,a[0]))+' of the deposit']:['go','share',a.length+' people still owe a deposit'])}
  for(const p of folk(t))if(t.people[p].status==='asked')o.push(['person',p,who(p).name+' has not answered']);
  return o;
}
function myTodos(t){
  const o=[],c=t.items.find(i=>i.kind==='cruise');
  if(c&&c.rooms.some(r=>r.price!=null)&&joins(t,S.me,c)){const k=pick(t,S.me,c.id)||{};if(!k.room)o.push(['item',c.id,'Pick your stateroom']);else if(!k.mate&&party(t,S.me)===1)o.push(['item',c.id,'Choose a roommate'])}
  if(sails(t)&&me()&&me().vifp==null)o.push(['about',S.me,'Add your '+numberName(t)]);
  if(me()?.status==='maybe')o.push(['join','','Say if you are in']);
  if(t.items.some(i=>i.kind==='activity'&&!joins(t,S.me,i)))o.push(['go','days','See the activities you can add']);
  return o;
}

const PARTS=[['cruise','Cruise','teal'],['stay','Stay','lilac'],['flight','Airfare','plum'],['car','Car','sun'],['activity','Activities','clay'],['fee','Trip fee and other','ink']];
function parts(ls){return PARTS.map(([k,n,c])=>({n,c,v:sum(ls.filter(l=>l.kind===k||(k==='fee'&&l.kind==='other')))})).filter(p=>p.v)}
const stack=ls=>{const tot=sum(ls)||1;return`<div class="stack">${parts(ls).map(p=>`<i class="${p.c}" style="width:${p.v/tot*100}%"></i>`).join('')}</div>`};
const key=ls=>`<ul class="key">${parts(ls).map(p=>`<li><i class="${p.c}"></i>${p.n}<b>${money(p.v)}</b></li>`).join('')}</ul>`;

const top=(h,sub='',right='')=>`<header class="top"><div><h1>${h}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="acts">${right}</div></header>`;
const addBtn=()=>boss()?btn('add','','Add to trip','ink','plus'):'';
const switcher=()=>`<label class="pick glass"><span class="sr">Trip</span><select id="trip">${mineTrips().map(t=>`<option value="${t.id}" ${t.id===T().id?'selected':''}>${esc(t.name)}</option>`).join('')}</select>${ic('chevron-down')}</label>`;

const V={
home(t){
  const n=left(t),ls=linesFor(t,S.me),tot=sum(ls),ids=inIds(t),fl=t.items.filter(i=>i.kind==='flight').slice(0,2),todo=boss()?[...myTodos(t).filter(x=>x[0]==='item'),...todos(t)]:myTodos(t);
  const real=t.items.filter(i=>!idle(t,i)),ok=real.filter(i=>i.confirmed).length;
  const all=mineTrips(),at=all.indexOf(t),first=todo[0],rest=todo.slice(1);
  return`<div class="bento">
  <section class="hero">${photo(t.img)}<div class="heroTop">${switcher()}<span class="row tight">${faces(ids,4)}${boss()?`<button class="round glass" data-a="editTrip" aria-label="Edit trip">${ic('pencil')}</button>`:''}</span></div><div class="heroText">${traveler()?`<p class="hi">Hello, ${esc(who(S.me).name)}</p>`:''}<h1>${esc(t.name)}</h1><p>${esc([t.place,t.start&&range(t.start,t.end)].filter(Boolean).join(', '))||'Place and dates not set yet'}</p>${n>0?`<p class="togo">${plural(n,'day')} to go</p>`:''}${all.length>1?`<div class="stops" aria-hidden="true">${all.map(x=>`<i class="${x===t?'on':''}"></i>`).join('')}</div>`:''}</div>${all.length>1?`<div class="turn">${btnRound('trip',all[(at-1+all.length)%all.length].id,'arrow-left','Previous trip')}${btnRound('trip',all[(at+1)%all.length].id,'arrow-right','Next trip')}</div>`:''}</section>
  ${first?`<button class="coupon" data-a="${first[0]}" data-v="${esc(first[1])}"><span><small>Next up</small><b>${esc(first[2])}</b></span><span class="stub">Open</span></button>`:''}
  <section class="tile cal">${calendar(t)}</section>
  <section class="tile count">${n==null?'<strong class="big none">No dates yet</strong><p>Add them to start the countdown.</p>':n>0?`<strong class="big">${n}</strong><p>${n===1?'day':'days'} to go</p>`:n>-Math.max(1,daysBetween(t.start,t.end))?'<strong class="big">Now</strong><p>The trip is on</p>':'<strong class="big">Done</strong><p>Hope it was a good one</p>'}
    ${real.length?`<div class="ticks" aria-hidden="true">${real.map(i=>`<i class="${i.confirmed?'on':''}"></i>`).join('')}</div><small>${ok} of ${real.length} prices confirmed</small>`:''}</section>
  <section class="tile mine"><h2>Your share</h2><strong class="big num" data-n="${tot}">${money(tot)}</strong>${ls.some(l=>l.est&&l.amount)?'<span class="est">Includes estimates</span>':''}${gaps(ls)?`<p class="hint">${plural(gaps(ls),'price')} still to come</p>`:''}${depositLeft(t,S.me)>0?`<p class="hint">${money(depositLeft(t,S.me))} deposit ${esc(depWhen(depositsFor(t,S.me).find(d=>d.left).due)||'comes first')}</p>`:''}${tot?stack(ls)+key(ls):'<p class="hint gap">Add bookings with prices to see your part here.</p>'}${!boss()&&hasWays(t)&&tot>(me()?.paid||0)?'<div class="foot2 payRow">'+btn('payNow','','Pay '+esc(who(t.owner).name),'ink','wallet')+btn('go','share','See the receipt','soft')+'</div>':btn('go','share','See the receipt','ink')}</section>
  <section class="tile route">${mapHTML(t)}<div class="routeBar glass">${placesOf(t).length?`<b>${plural(placesOf(t).length,'stop')}</b><span>${esc(placesOf(t).join(', '))}</span>`:'<b class="grow">No places yet</b>'}<button class="round" data-a="go" data-v="days" aria-label="Open day by day">${ic('arrow-right')}</button></div></section>
  <section class="tile fly${fl.length?'':' none'}"><h2>${ic('plane')}Flights</h2>${fl.length?fl.map(f=>`<button class="plain wide" data-a="item" data-v="${f.id}"><span class="leg"><small>${[wd(f.start),esc(f.startTime)].filter(Boolean).join(', ')}</small><b>${esc(f.from)}</b>${ic('arrow-right')}<b>${esc(f.to)}</b></span>${f.end&&f.end!==f.start?`<span class="leg"><small>${[wd(f.end),esc(f.endTime)].filter(Boolean).join(', ')}</small><b>${esc(f.to)}</b>${ic('arrow-right')}<b>${esc(f.from)}</b></span>`:''}</button>`).join(''):`<p>No flights added.</p>${boss()?btn('add','flight','Add a flight','soft mt'):''}`}</section>
  <section class="tile todo${rest.length?'':' none'}"><h2>Still open</h2>${rest.length?`<ul>${rest.slice(0,5).map(([a,v,l])=>`<li><button data-a="${a}" data-v="${esc(v)}"><i></i><span>${esc(l)}</span>${ic('chevron-right')}</button></li>`).join('')}</ul>${rest.length>5?`<small>and ${rest.length-5} more</small>`:''}`:`<p>Nothing ${first?'else ':''}is waiting on you.</p>`}</section>
  <section class="tile next"><h2>First days</h2>${t.days.length?`<ol>${t.days.slice(0,4).map(d=>`<li><small>${fd(d.date,{weekday:'short'})} ${pd(d.date).getDate()}</small><i class="node"></i><button data-a="day" data-v="${d.day}"><b>${esc(dayName(d))}</b><small>${esc(times(d))||'All day'}</small></button></li>`).join('')}</ol>`:'<p>Days appear once a trip has dates.</p>'}</section>
  </div>
  <section class="others"><h2>Your trips</h2><div class="trips">${mineTrips().map(x=>`<button class="trip" data-a="trip" data-v="${x.id}" ${x.id===t.id?'aria-current="true"':''}>${photo(x.img)}<span><b>${esc(x.name)}</b><small>${range(x.start,x.end)}</small></span></button>`).join('')}${role&&role!=='host'?'':`<button class="trip new" data-a="newTrip">${ic('plus')}<span><b>New trip</b><small>Name, dates and people</small></span></button>`}</div></section>${role&&role!=='host'?btn('door','','Sign out','card2 mt','log-out'):''}
  <p class="note"><span id="saved">${SAID[store.st.state]}</span> Cover photos from Unsplash. Map from Mapzen terrain tiles, with data from NOAA ETOPO1, USGS and others.</p>`},

plan(t){
  const opt=t.items.filter(i=>idle(t,i)),menu=opt.length>MANY?opt:[],g=['cruise','stay','flight','car','activity','other'].map(k=>[k,t.items.filter(i=>i.kind===k&&!menu.includes(i))]).filter(x=>x[1].length);
  return top('Plan',esc(t.name)+(t.start?', '+range(t.start,t.end):''),addBtn())+(g.length||menu.length?`<div class="cards">${g.flatMap(([k,a])=>a).map(it=>{const on=isIn(t,S.me)||me()?.status==='maybe'?joins(t,S.me,it):false,ids=sharers(t,it).filter(p=>isIn(t,p));return`<button class="card" data-a="item" data-v="${it.id}">${it.img||okPics(it).length?`<span class="shot">${thumb(it)}<span class="tag glass">${KIND[it.kind][1]}, ${esc(gist(it))}</span></span>`:`<span class="band ${TINT[it.kind]}"><span>${ic(KIND[it.kind][0])}${KIND[it.kind][1]}</span><strong>${esc(gist(it))}</strong></span>`}<span class="body"><b>${esc(it.name)}</b><small>${esc([it.provider,it.start&&range(it.start,it.end)].filter(Boolean).join(', '))}</small><span class="row"><strong>${priceLabel(it)}</strong>${it.confirmed?`<span class="ok">${ic('check')}Confirmed</span>`:estTag}</span><span class="row foot">${ids.length?faces(ids):'<small>Nobody yet</small>'}<small>${on?'You are on this':'Not on this'}</small></span></span></button>`}).join('')}</div>${menu.length?`<section class="menu"><h2>Activities to choose from</h2>${byPort('plan',menu,xs=>xs.map(i=>mini(t,i)).join(''))}</section>`:''}`:`<div class="empty"><h2>Nothing booked yet</h2><p>${boss()?'Paste a link or type in a cruise, Airbnb, car or flight.':esc(who(t.owner).name)+' has not added any bookings.'}</p>${boss()?btn('add','','Add a booking','ink','plus'):''}</div>`)+offers(t)},

days(t){
  const cur=t.days.find(d=>d.day===day)||null;
  return`<div class="split"><div class="mapPane">${mapHTML(t,findPlace(cur?.place))}</div><div class="dayPane">${top('Days',esc(t.name))}
  ${t.days.length?`<div class="chips scroll">${`<button class="chip" data-a="day" data-v="" aria-pressed="${!cur}">All</button>`+t.days.map(d=>`<button class="chip" data-a="day" data-v="${d.day}" aria-pressed="${d===cur}">${fd(d.date,{weekday:'short'})} ${pd(d.date).getDate()}</button>`).join('')}</div>
  <ol class="line">${t.days.filter(d=>!cur||d===cur).map(d=>{const its=t.items.filter(i=>i.start===d.date&&i.kind!=='cruise'),before=d.day===1?t.items.filter(i=>i.start&&i.start<d.date):[];return(before.length?`<li class="pre"><span class="when"><b>${fd(before[0].start,{weekday:'short'})}</b>${pd(before[0].start).getDate()}</span><div><h2>Before you leave</h2>${before.map(i=>mini(t,i)).join('')}</div></li>`:'')+`<li><span class="when"><b>${fd(d.date,{weekday:'short'})}</b>${pd(d.date).getDate()}</span><div><div class="dayHead">${pic('day|'+d.date,d,d.place)||photo(dayPic(d))}<div class="grow"><h2>${esc(d.place||d.note||(its.length?plural(its.length,'booking'):dayName(d)))}</h2><small>${esc([d.place&&d.note,times(d)].filter(Boolean).join('. '))}</small></div>${boss()?`<button class="round" data-a="editDay" data-v="${d.date}" aria-label="Edit ${wd(d.date)}">${ic('pencil')}</button>`:''}</div>${(opt=>its.filter(i=>!opt.includes(i)).map(i=>mini(t,i)).join('')+(opt.length?fold('day'+d.date,'Activities to choose from',opt.length,opt.map(i=>mini(t,i)).join('')):''))((a=>a.length>MANY?a:[])(its.filter(i=>idle(t,i))))}</div></li>`}).join('')}</ol>`:`<div class="empty"><h2>No days yet</h2><p>Each day appears here once the trip has dates.</p>${boss()?btn('editTrip','','Add dates','ink','calendar-days'):''}</div>`}</div></div>`},

crew(t){
  const by=s=>folk(t).filter(p=>t.people[p].status===s),row=p=>{const q=t.people[p],tot=q.status==='out'?0:totalFor(t,p),see=boss()||p===S.me;return`<li><button data-a="person" data-v="${p}">${face(p,'lg')}<span class="grow"><b>${esc(nameOf(p))}</b><small>${p===t.owner?'Organizer':q.status==='in'?esc(roomOf(t,p)):{maybe:'Thinking about it',asked:'Invited, no answer yet',out:'Not coming'}[q.status]}${guestsOf(t,p).length&&q.status!=='out'?', with '+esc(guestNames(t,p)):''}${boss()&&p!==t.owner&&q.status==='in'&&depositLeft(t,p)>0?', deposit not paid':''}</small></span>${see&&q.status==='in'?`<span class="pay"><b>${money(q.paid)}</b><small>of ${money(tot)}</small></span>`:''}${see&&q.status==='in'?`<span class="meter"><i style="width:${Math.min(100,q.paid/(tot||1)*100)}%"></i></span>`:''}${ic('chevron-right')}</button></li>`};
  const paid=inIds(t).reduce((a,p)=>a+t.people[p].paid,0),g=groupTotal(t);
  return top('Crew',people(heads(t,by('in')))+' in',keeper()?btn('go','pins','Share','card2','send'):'')+`<div class="two"><div>${[['in','Going'],['maybe','Maybe'],['asked','Waiting to hear'],['out','Not coming']].map(([s,l])=>by(s).length?`<section class="panel"><h2>${l}</h2><ul class="people">${by(s).map(row).join('')}</ul></section>`:'').join('')}</div>
  <aside>${boss()?`<section class="panel invite"><h2>Add someone</h2><form id="peopleForm">${asks(t)}<div class="foot2"><button class="btn ink">Add to trip</button></div></form><p class="hint">Then open Share and send them the link. They pick their name and make their own PIN.</p></section><section class="panel"><h2>Plus ones</h2><p>Each person can bring</p><div class="chips">${[0,1,2,3,4].map(n=>`<button class="chip" data-a="plusAll" data-v="${n}" aria-pressed="${(t.plus||0)===n}">${n||'Nobody'}</button>`).join('')}</div><p class="hint">Open a person to give them a different number. Their guests count in every split and total.</p></section>`:''}
  ${boss()?`<section class="tile coll"><h2>Collected so far</h2><strong class="big">${money(paid)}</strong><p>of ${money(g)} for ${heads(t,by('in'))} going</p><div class="meter wide"><i style="width:${Math.min(100,paid/(g||1)*100)}%"></i></div></section>`:''}</aside></div>`},

share(t){
  const ls=linesFor(t,S.me),ids=inIds(t),q=me(),left_=sum(ls)-(q?.paid||0);
  return top('Costs',esc(t.name))+`<div class="two cost"><div class="printer"><div class="slot"></div><div class="paperWrap">${receipt(t,S.me)}</div></div>
  <aside>${boss()?`<section class="panel"><h2>What everyone owes</h2><ul class="bars">${ids.map(p=>{const l=linesFor(t,p),mx=Math.max(...ids.map(x=>totalFor(t,x)));return`<li><button data-a="person" data-v="${p}">${face(p)}<span class="grow"><span class="row"><b>${esc(nameOf(p))}</b><b>${money(sum(l))}</b></span><span class="barOut" style="width:${sum(l)/(mx||1)*100}%">${stack(l)}</span></span></button></li>`}).join('')}</ul><div class="row totalRow"><span>Whole trip</span><b>${money(groupTotal(t))}</b></div></section>`:''}
  ${boss()&&feeTwice(t)?`<section class="panel warnMe"><h2>The cruise may be counted twice</h2><p>The trip fee is ${money(t.fee)}, the same as the ${esc(feeTwice(t).name)} fare. Everyone already pays for the room they pick, so this adds it again.</p><div class="foot2">${btn('noFee','','Remove the trip fee','ink','check')}${btn('fee','','Change it','card2')}</div></section>`:''}
  ${payPanel(t,left_)}
  ${depPanel(t)}
  <section class="panel"><h2>How it is split</h2><dl class="how">${t.items.filter(i=>i.kind!=='activity').map(i=>{const n=heads(t,sharers(t,i,S.me));return`<div><dt>${esc(i.name)}</dt><dd>${i.kind==='cruise'?'Each person pays for their own bed':i.price?.basis==='per_person'?'Each person pays their own':n===1?'One person is using it so far':n?'Shared evenly by the '+people(n)+' using it':'Nobody is using it yet'}</dd></div>`}).join('')}<div><dt>Activities</dt><dd>Only the people who add them</dd></div><div><dt>Trip fee</dt><dd>${t.fee?money(t.fee)+' each':'None yet'}${t.fee&&t.feeFor?', for '+esc(t.feeFor[0].toLowerCase()+t.feeFor.slice(1)):''}${boss()?` <button class="textBtn" data-a="fee">Change</button>`:''}</dd></div></dl></section></aside></div>`},

join(t){
  const ls=linesFor(t,S.me),tot=sum(ls),c=t.items.find(i=>i.kind==='cruise'),shared=t.items.filter(i=>['stay','car','flight','other'].includes(i.kind)),acts=t.items.filter(i=>i.kind==='activity'),ids=inIds(t).filter(p=>p!==S.me);
  if(joinDone)return`<div class="done"><div class="doneText"><h1>You are in, ${esc(who(S.me).name)}</h1><p>${esc(who(t.owner).name)} can see your choices. This is what you will be covering.</p>${btn('go','home','Open the trip','ink','arrow-right')}</div><div class="printer print"><div class="slot"></div><div class="paperWrap">${receipt(t,S.me)}</div></div></div>`;
  const missing=c&&c.rooms.some(r=>r.price!=null)&&joins(t,S.me,c)&&!pick(t,S.me,c.id)?.room;
  return`<div class="invitePage"><section class="hero cover">${photo(t.img)}${S.trips.some(x=>isIn(x,S.me))?btn('mine','','Your trips','glass back','arrow-left'):''}<div class="heroText"><p class="hi">Hello, ${esc(who(S.me).name)}. ${esc(who(t.owner).name)} invited you to</p><h1>${esc(t.name)}</h1></div></section>
  <section class="facts"><div><small>When</small><b>${range(t.start,t.end)}${t.start?', '+pd(t.start).getFullYear():''}</b></div><div><small>Where</small><b>${esc(t.place)||'Not set yet'}</b></div><div><small>Going</small><b class="who">${faces(ids)}${people(heads(t,ids))}</b></div></section>
  <div class="two joinGrid"><div>
  ${t.items.length?'':`<section class="block"><h2>Nothing booked yet</h2><p>${esc(who(t.owner).name)} is still adding bookings. You can say you are in now and see your costs as they are added.</p></section>`}
  ${aboutBlock(t)}
  ${c?`<section class="block"><h2>Pick your stateroom</h2><p>Fares are per person with two in a room.</p>${roomPicker(t,c)}</section>`:''}
  ${shared.length?`<section class="block"><h2>What you will share</h2><ul class="toggles">${shared.map(i=>`<li>${thumb(i)}<span class="grow"><b>${esc(i.name)}</b><small>${esc(KIND[i.kind][1])}${i.start?', '+range(i.start,i.end):''}</small></span><span class="amt">${joins(t,S.me,i)?money(linesFor(t,S.me).find(l=>l.id===i.id)?.amount)||'No price yet':'Not included'}</span>${toggle(t,i)}</li>`).join('')}</ul></section>`:''}
  ${acts.length?`<section class="block"><h2>Add an activity</h2>${(row=>acts.length>MANY?byPort('join',acts,row):row(acts))(xs=>`<ul class="toggles">${xs.map(i=>`<li data-a="item" data-v="${i.id}">${thumb(i)}<button class="grow plain" data-a="item" data-v="${i.id}"><b>${esc(i.name)}</b><small>${esc([i.place,fd(i.start)].filter(Boolean).join(', '))}</small></button><span class="amt">${money(itemTotal(i))||'No price yet'}</span>${toggle(t,i)}</li>`).join('')}</ul>`)}</section>`:''}
  </div><aside class="stick">${receipt(t,S.me,true)}${traveler()?`<button class="textBtn" data-a="door">Not ${esc(who(S.me).name)}? Sign out</button>`:''}</aside></div>
  <div class="yes glass"><div><small>${missing?'So far':'You would pay'}</small><strong class="num" data-n="${tot}">${money(tot)}</strong></div><button class="btn soft" data-a="status" data-v="maybe">Maybe</button><button class="btn ink" data-a="yes">I'm in</button></div></div>`}
};
// Share links by trip: undefined until asked for, then the link, or empty when it could not be made.
const links={},getLink=async(id,fresh)=>{links[id]=links[id]||null;try{links[id]=await pins.link(id,fresh)}catch{links[id]=links[id]||''}};
// Only the organizer reaches this page, and only while viewing as themselves.
V.pins=t=>{
  const all=folk(t).filter(p=>p!==HOST),n=all.filter(p=>pins.has(p)).length;
  const u=links[t.id];if(!(t.id in links)&&pins.link)getLink(t.id).then(()=>screen==='pins'&&!editPin&&paint());
  return top('Share','Only you can open this page')+`<div class="two"><div><section class="panel share"><h2>Invite the crew</h2><p>Send one link to everyone. Each person picks their name, makes their own PIN, and sees only the trips they are on.</p>${pins.link?u?`<div class="linkBox"><input id="link" readonly value="${esc(u)}" aria-label="Share link"><button class="round" data-a="copyLink" aria-label="Copy link">${ic('copy')}</button></div><div class="foot2">${btn('shareLink','','Share the link','ink','send')}${btn('newLink','','Make a new link','danger')}</div>`:`<p class="hint" role="status">${u===''?'The link is not ready. Check your connection, then open this page again.':'Getting the link'}</p>`:`<div class="foot2">${btn('tryJoin','','See what they see','ink','eye')}</div><p class="hint">This preview is private to you, so its link cannot be sent. The link appears here on the real page.</p>`}</section><section class="panel pinList">${all.length?`<h2>${n} of ${all.length} joined</h2><ul>${all.map(p=>{
    const on=pins.has(p),ed=editPin===p,ok=saved?.p===p;
    return`<li><div class="row">${face(p,'lg')}<span class="grow"><b>${esc(who(p).name)}</b><small>${on?'Joined '+new Date(pins.when(p)).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'No PIN yet'}</small></span>${ed?'':btn('editPin',p,on?'Reset PIN':'Set PIN','soft')}</div>
    ${ed?`<form id="newPin" novalidate><label class="pin" for="setPin"><span class="sr">New PIN for ${esc(who(p).name)}</span><input id="setPin" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-describedby="setMsg"><span class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</span></label><p id="setMsg" role="status">Six digits for ${esc(who(p).name)}</p><div class="foot2"><button class="btn ink">Save PIN</button>${btn('rollPin','','Pick one for me','soft','dices')}${on?btn('dropPin',p,'Turn off PIN','danger'):''}${btn('editPin','','Cancel','soft')}</div></form>`:''}
    ${ok&&!ed?`<div class="fresh"><p><b>${saved.show?saved.pin.slice(0,3)+' '+saved.pin.slice(3):'Saved and hidden'}</b><small>Send it to ${esc(who(p).name)} before you leave this page.</small></p><div class="foot2">${btn('showPin','',saved.show?'Hide':'Show','soft','eye')}${btn('copyPin','','Copy message','soft','copy')}</div></div>`:''}</li>`}).join('')}</ul>`:`<h2>Nobody to give a PIN to yet</h2><p class="hint gap">Add the people on this trip first.</p>${btn('go','crew','Open Crew','ink')}`}</section></div>
  <aside><section class="panel"><h2>How PINs work</h2><dl class="how"><div><dt>They make their own</dt><dd>A PIN is hidden the moment it is saved. Nobody can read it later, including you.</dd></div><div><dt>If someone forgets theirs</dt><dd>Tap Reset PIN and turn it off. They open the link again and make a new one.</dd></div><div><dt>If the link gets out</dt><dd>Make a new link. People who already joined keep their PIN.</dd></div><div><dt>Where they type it</dt><dd>At the top left of the sign-in page.</dd></div></dl>${pins.link?'':btn('door','','See the sign-in page','soft')}</section></aside></div>`};
// The month around the trip, with its days joined like stops on a route.
function calendar(t){
  if(!t.start)return`<h2>Calendar</h2><p class="hint gap">Trip days show here once the dates are set.</p>${boss()?btn('editTrip','','Add dates','ink','calendar-days'):''}`;
  const s=pd(t.start),m0=new Date(s.getFullYear(),s.getMonth()+calOff,1),from=new Date(m0);from.setDate(1-m0.getDay());const n=daysBetween(t.start,t.end),iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const cells=Array.from({length:Math.ceil((m0.getDay()+new Date(m0.getFullYear(),m0.getMonth()+1,0).getDate())/7)*7},(_,i)=>{const d=new Date(from);d.setDate(d.getDate()+i);const k=iso(d),day=t.days.find(x=>x.date===k),on=k>=t.start&&k<=t.end,end=k===t.start||k===t.end;
    const c=`${d.getMonth()===m0.getMonth()?'':'off'} ${on?'on':''} ${end?'end':''} ${on&&k>t.start?'l':''} ${on&&k<t.end?'r':''}`;return on&&day?`<button class="${c}" data-a="day" data-v="${day.day}" aria-label="${wd(k)}, day ${day.day}"><span>${d.getDate()}</span></button>`:`<span class="${c}"><span>${d.getDate()}</span></span>`});
  return`<div class="row"><h2>${m0.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</h2><small class="nights">${plural(n,'night')}</small><span class="row tight">${btnRound('cal',-1,'arrow-left','Previous month')}${btnRound('cal',1,'arrow-right','Next month')}</span></div><div class="grid7"><span class="dow" aria-hidden="true">${['S','M','T','W','T','F','S'].map(x=>`<i>${x}</i>`).join('')}</span>${cells.join('')}</div>`}
const roomOf=(t,p)=>{const c=t.items.find(i=>i.kind==='cruise');if(!c||!joins(t,p,c))return'Going';const k=pick(t,p,c.id)||{},r=c.rooms.find(x=>x.id===k.room);return r?r.name+(party(t,p)>1?'':k.mate&&k.mate!=='solo'?' with '+nameOf(k.mate).replace('You','you'):k.mate==='solo'?', alone':', needs a roommate'):'No stateroom yet'};
const dayName=d=>d.place||d.note||'Nothing planned yet';
const dayPic=d=>/\bat sea\b/i.test(d.place+' '+d.note)?'sea':{Miami:'miami',Nassau:'nassau'}[findPlace(d.place)];
const READ_=!!window.readPage,SAID={waiting:'Looking for your saved trips.',saving:'Saving.',saved:READ_?'Saved to your Getaway account, on every device you sign in on.':'Saved with this page, on every device you open it on.',slow:'Your saved trips cannot be reached yet. This is the copy in this browser.',failed:'The last change is not saved with this page yet. It is kept in this browser.',local:'Saved in this browser only.'};
const times=d=>d.arrive&&d.depart?d.arrive+' to '+d.depart:d.arrive?'Arrives '+d.arrive:d.depart?'Leaves '+d.depart:'';
const priceLabel=it=>it.kind==='cruise'?(()=>{const p=it.rooms.map(r=>r.price).filter(x=>x!=null);return p.length?'From '+money(Math.min(...p))+' each'+(!it.taxes&&it.rooms.every(r=>r.price==null||r.tax)?', taxes included':it.untaxed&&!it.taxes?', before taxes':''):'No fares yet'})():itemTotal(it)==null?'No price yet':money(itemTotal(it))+(it.price.basis==='per_person'?' each':' total');
const toggle=(t,i)=>`<button class="switch" role="switch" aria-checked="${joins(t,S.me,i)}" aria-label="Include ${esc(i.name)}" data-a="toggle" data-v="${i.id}"><i></i></button>`;
const mini=(t,i)=>`<div class="mini" data-a="item" data-v="${i.id}">${thumb(i)}<button class="grow plain" data-a="item" data-v="${i.id}"><b>${esc(i.name)}</b><small>${[esc(i.startTime),i.kind==='activity'?(itemTotal(i)==null?'No price yet':money(itemTotal(i))+(i.price.basis==='per_person'?' each':' total')):KIND[i.kind][1]].filter(Boolean).join(', ')}</small></button>${i.kind==='activity'?(joins(t,S.me,i)?`<button class="btn added" data-a="toggle" data-v="${i.id}">${ic('check')}Added</button>`:`<button class="btn ink" data-a="toggle" data-v="${i.id}">Add</button>`):''}</div>`;
function roomPicker(t,c){
  const k=pick(t,S.me,c.id)||{},rooms=c.rooms.filter(r=>r.price!=null||r.id===k.room),free=folk(t).filter(p=>p!==S.me&&['in','maybe'].includes(t.people[p].status)&&party(t,p)===1&&(!pick(t,p,c.id)?.mate||pick(t,p,c.id).mate===S.me)),n=party(t,S.me);
  return`${rooms.length?'':'<p class="hint">No fares added yet.</p>'}<div class="rooms">${rooms.map(r=>`<div class="roomBox">${pic('room|'+c.id+'|'+r.id,r,r.name)}<button class="room" data-a="room" data-v="${c.id}|${r.id}" aria-pressed="${k.room===r.id}"><b>${esc(r.name)}</b><small>${esc(r.about||'')}</small><strong>${r.price==null?'No fare yet':money(r.price)}</strong></button></div>`).join('')}</div>
  ${k.room?(n>1?`<div class="mates"><span>Sharing with ${esc(guestNames(t,S.me))}</span></div>${n>4?`<p class="hint">A room holds up to four, so this counts ${Math.ceil(n/4)} rooms.</p>`:''}${n>2&&c.third==null?`<p class="hint">The third and fourth guests in a room often pay less. This counts the full fare until their fare is added.</p>`:''}`:`<div class="mates"><span>Sharing with</span><div class="chips">${free.map(p=>`<button class="chip" data-a="mate" data-v="${c.id}|${p}" aria-pressed="${k.mate===p}">${face(p)}${esc(who(p).name)}</button>`).join('')}<button class="chip" data-a="mate" data-v="${c.id}|" aria-pressed="${!k.mate}">Find me someone</button><button class="chip" data-a="mate" data-v="${c.id}|solo" aria-pressed="${k.mate==='solo'}">Just me</button></div></div>${k.mate==='solo'?'<p class="hint">Cruise lines usually charge both fares when one person has the room.</p>':''}`)+bill(t,c,k):''}`}
// The same lines the receipt uses, so the two can never disagree.
function bill(t,c,k){
  const room=c.rooms.find(r=>r.id===k.room);if(!room||room.price==null)return'';
  const ls=linesFor(t,S.me).filter(l=>l.id.startsWith(c.id)),base=ls.filter(l=>!/(tips|ins)$/.test(l.id)),heads_=party(t,S.me),two=heads_===1&&k.mate&&k.mate!=='solo';
  return`<div class="bill"><h3>What your cruise costs</h3><dl>${base.map((l,i)=>`<div><dt>${i?esc(l.name):'Cruise fare'}</dt><dd>${money(l.amount)}</dd></div>`).join('')}</dl>
  ${[['tips','Gratuities',tipRate(c,isSuite(room))==null?'For the crew, paid ahead':tipsHow(c,room,tipped(t,S.me))],['ins','Travel insurance',/carnival/i.test(c.provider)?'Not sold to residents of New York, Puerto Rico, British Columbia or Quebec':'Sold by the cruise line']].map(([x,n,d])=>{const a=x==='tips'?(y=>y==null?null:y*tipped(t,S.me))(tipsEach(c,room)):(y=>y==null?null:y*heads_)(extra(c,room,x,heads_===1&&k.mate==='solo'));return a==null?'':`<div class="opt"><span class="grow"><b>${n}</b><small>${d}</small></span><span class="amt">${money(a)}</span><button class="switch" role="switch" aria-checked="${!!k[x]}" aria-label="Add ${n.toLowerCase()}" data-a="extra" data-v="${c.id}|${x}"><i></i></button></div>`}).join('')}
  <div class="row grand"><span>Your cruise total</span><strong>${money(sum(ls))}</strong></div>${two?`<p class="hint">${two&&room.tax&&!c.taxes?'The room comes to '+money(room.price*2)+' for two, taxes included.':'The fares for the room come to '+money((room.price+(c.taxes||0))*2)+' for two.'}</p>`:''}${room.dep&&!depSet(c)?`<p class="hint">Deposit to book this room: ${money(room.dep)}, part of the price.</p>`:''}</div>`}
const pageSays=(it,k)=>{const a=[...new Set((it.rooms||[]).map(r=>r[k]).filter(x=>x!=null))].sort((x,y)=>x-y);return a.length?a.length>1?money(a[0])+' to '+money(a.at(-1)):money(a[0]):''};
const lineRate=(it,s)=>{const r=tipRate({provider:it.provider},s);return r==null?'':r/100};
const extraFields=it=>fld('third','Fare for 3rd and 4th guests',it.third==null?'':it.third/100,'money','','Same fare')+fld('tipDay','Gratuity a day, standard room',it.tipDay==null?(it.tips!=null?it.tips/100/nights(it):''):it.tipDay/100,'money','',String(lineRate(it)))+fld('tipSuite','Gratuity a day, suite',it.tipSuite==null?'':it.tipSuite/100,'money','',String(lineRate(it,true)))+fld('ins','Insurance per person',it.ins==null?'':it.ins/100,'money','',pageSays(it,'ins'))+`<p class="hint full">Each traveler chooses gratuities and insurance for themselves. Gratuity is the daily amount times ${plural(nights(it),'night')}, for each guest aged two or older.${lineRate(it)?' Leave it empty to use '+esc(it.provider)+'’s '+money(lineRate(it)*100)+' and '+money(lineRate(it,true)*100)+'.':''}${pageSays(it,'ins')||it.ins!=null?'':' No insurance price has been read, so type one in to offer it.'}</p>`;
function receipt(t,p,brief){
  const ls=linesFor(t,p),tot=sum(ls),q=t.people[p],paid=q?.paid||0,g=gaps(ls),est=ls.some(l=>l.est&&l.amount);
  return`<article class="paper"><h2>${esc(t.name)}</h2><p>${esc(who(p).name)}${t.start?', '+range(t.start,t.end):''}</p>
  <ul>${ls.length?'':'<li><span>Nothing to pay yet</span></li>'}${ls.map(l=>`<li><span>${esc(l.name)}<small>${esc(l.detail)}${l.est&&l.amount!=null?', estimate':''}</small></span><b class="${l.amount==null?'none':''}">${l.amount==null?'To add':money(l.amount)}</b></li>`).join('')}</ul>
  <div class="row grand"><span>Total</span><strong class="num" data-n="${tot}">${money(tot)}</strong></div>
  ${brief?'':`<div class="row"><span>Paid</span><b>${money(paid)}</b></div><div class="row due"><span>${tot-paid<0?'Owed back':'Left to pay'}</span><b>${money(Math.abs(tot-paid))}</b></div>`}${depositsFor(t,p).map(d=>`<div class="row depRow"><span>Deposit<small>${esc([d.name,d.left?depWhen(d.due):''].filter(Boolean).join(', '))}</small></span><b>${d.left?money(brief?d.amount:d.left)+(d.left<d.amount&&!brief?' left':''):'Paid'}</b></div>`).join('')}
  ${depositsFor(t,p).some(d=>d.left)?'<p class="fine calm">A deposit is the first part of the total, not extra.</p>':''}${g||est?`<p class="fine">${g?plural(g,'price')+' still to come. ':''}${est?'Estimates can change until '+esc(who(t.owner).name)+' confirms them.':''}</p>`:''}</article>`}

// The guest number and plus ones, on the invitation and on a person's page.
let G=null;
function aboutBlock(t,id=S.me){
  const q=t.people[id],gs=guestsOf(t,id),max=mayBring(t,id),c=sails(t);if(!q||!c&&!max&&!gs.length)return'';const on=screen==='join'&&!sheet;
  const rows=[c&&[numberName(t).replace(/^./,x=>x.toUpperCase()),q.vifp||(q.vifp===''?'None':'Not added yet')],(max||gs.length)&&['Guests',gs.length?guestNames(t,id):'Up to '+max+', none added']].filter(Boolean);
  return`<section class="${on?'block':''} aboutMe">${on?`<h2>${max||gs.length?'You and your guests':'Your details'}</h2>`:''}<dl class="spec">${rows.map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>${btn('about',id,q.vifp!=null||gs.length?'Change details':max?(c?'Add number and guests':'Add guests'):'Add the number',on?'card2':'soft','user-plus')}</section>`}
const takeGuests=()=>G.guests.forEach((g,i)=>{if(!$('#gn_'+i))return;g.name=val('gn_'+i).slice(0,40);if($('#gv_'+i))g.vifp=val('gv_'+i);g.baby=$(`[name=baby][value="${i}"]`).checked});
let D_=null,P_=null;const takePay=()=>P_.forEach((l,i)=>{if($('#ln_'+i)){l.name=val('ln_'+i);l.url=val('lu_'+i)}});
const payUrl=(t,k,cents)=>WAYS[k][3]?.(t.pay[k],(cents/100).toFixed(2),t.name);
let payHow='';const hasWays=t=>Object.keys(WAYS).some(k=>t.pay?.[k])||linksToPay(t).length>0;
// Two taps instead of typing: the deposit on its own, or everything that is left.
const amounts=(id,dep,all)=>dep>0&&all>dep?`<div class="chips amts">${[['Deposit',dep],['Everything left',all]].map(([l,a],i)=>`<button type="button" class="chip" data-a="amt" data-v="${id}|${a}" aria-pressed="${!i}">${l} ${money(a)}</button>`).join('')}</div>`:'';
function depPanel(t){
  const its=t.items.filter(i=>i.kind!=='activity');if(!boss()||!its.length)return'';
  const all=inIds(t).filter(p=>p!==t.owner&&depositsFor(t,p).length),owe=oweDep(t);
  return`<section class="panel"><h2>Deposits</h2><p>${its.some(hasDep)?(all.length?all.length-owe.length+' of '+people(all.length)+' paid so far.'+(owe.length?' Waiting on '+esc(andList(owe.map(p=>who(p).name)))+'.':''):'Nobody else owes one yet.'):'If a booking needs money up front, add the deposit here. It counts toward each person’s total.'}</p><ul class="linkList">${its.map(i=>`<li><button class="plain depPick" data-a="dep" data-v="${i.id}"><span class="grow"><b>${esc(i.name)}</b><small>${esc(depText(i)||(!depSet(i)&&depSaid(i)?(i.provider||'The page')+' asks for '+depSaid(i).text+' each':'No deposit'))}</small></span>${ic('chevron-right')}</button></li>`).join('')}</ul></section>`}
function payPanel(t,due){
  const w=Object.keys(WAYS).filter(k=>t.pay?.[k]),bank=linksToPay(t),names=[...w.map(k=>WAYS[k][0]),...bank.map(l=>l.name)],dep=Math.min(Math.max(0,due),depositLeft(t,S.me))||depositLeft(t,S.me),first=dep||due;
  if(boss())return`<section class="panel"><h2>How people pay you</h2><p>${names.length?esc(andList(names))+(names.length>1?' are':' is')+' on everyone’s Costs page.':'Add your Venmo, Cash App, PayPal, Zelle or a link from your bank, and everyone gets a button that pays you.'}</p>${btn('payWays','',names.length?'Change':'Add ways to pay','soft mt','wallet')}</section>`;
  const mine=me()?.sent||[],host=esc(who(t.owner).name);if(!names.length&&!mine.length)return'';
  return`<section class="panel payMe"><h2>Pay ${host}</h2>${names.length?`${amounts('payAmt',dep,due)}<div class="fields one">${fld('payAmt','Amount',first>0?first/100:'','money')}</div><div class="ways">${w.map(k=>k==='zelle'?`<button class="btn soft" data-a="copyZelle">${ic('copy')}<span>Copy ${host}’s Zelle: ${esc(t.pay.zelle)}</span></button>`:`<a class="btn ink" data-pay="${k}" href="${esc(payUrl(t,k,Math.max(0,first)))}" target="_blank" rel="noopener noreferrer">${WAYS[k][0]}${ic('external-link')}</a>`).join('')}${bank.map(l=>`<a class="btn soft bank" data-bank="${l.id}" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer"><span class="grow"><b>${esc(l.name)}</b><small>Opens ${esc(siteOf(l.url))}</small></span>${ic('external-link')}</a>`).join('')}</div><p class="hint">${bank.length?'On '+(bank.length>1?'these pages':esc(bank[0].name))+' you type the amount yourself. ':''}The payment happens ${bank.length?'there':'in that app'}. Come back and tap below, so ${host} knows to look for it.</p>${btn('sent','','I sent it','soft','check')}`:''}
  ${mine.length?`<ul class="linkList">${mine.map(x=>`<li><span class="grow"><b>${esc((money(x.amount)+' '+howPaid(x.how)).trim())}</b><small>${fd(x.at)}. ${x.done==='got'?host+' received it':x.done==='no'?host+' did not receive it':'Waiting for '+host+' to confirm'}</small></span>${x.done?'':btn('unsend',x.id,'Undo','textish')}</li>`).join('')}</ul>`:''}</section>`}
// Offers: the organizer sees what was found and turns on the ones the group should see.
const live_=o=>!o.until||o.until>=today();
// The list is checked every day. The newest one wins, so a changed offer updates itself and one that ended goes away, also where it was already turned on.
let FEED=FOUND;const ourOffer=o=>o.found||FOUND.list.some(f=>f.id===o.id);
const offerNow=o=>FEED.list.find(f=>f.id===o.id)||(ourOffer(o)?null:o);
function takeFeed(v){
  if(!v||!isoDate(v.on)||v.on<FOUND.on||!Array.isArray(v.list))return;
  FEED={on:v.on,list:v.list.filter(o=>o&&okId(o.id)&&['line','name','gives'].every(k=>typeof o[k]==='string')&&['terms','until','sails','needs','code','from','url'].every(k=>o[k]==null||typeof o[k]==='string')&&(!o.until||isoDate(o.until))&&(!o.sails||isoDate(o.sails)))};
  if(T()&&screen==='plan'){paint()}}
function offerRow(o,on,own){return`<li><div class="row"><b class="grow">${esc(o.name)}</b>${boss()?`<button class="switch" role="switch" aria-checked="${on}" aria-label="Show ${esc(o.name)} to the group" data-a="offerOn" data-v="${esc(o.id)}"><i></i></button>`:''}</div><p>${esc(o.gives)}</p>${o.needs?`<p class="needs">${ic('key-round')}<span>${esc(o.needs)}</span></p>`:''}${o.code?`<button class="code" data-a="copyCode" data-v="${esc(o.code)}">${ic('copy')}<span>${esc(o.code)}</span></button>`:''}<small>${esc([o.until&&'Ends '+fd(o.until,daysBetween(today(),o.until)>90?{month:'long',day:'numeric',year:'numeric'}:undefined)+'.',o.terms].filter(Boolean).join(' '))}</small>${/^https:\/\//.test(o.url||'')?`<a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${o.from?'Found at '+esc(o.from):'Open the offer'}${ic('external-link')}</a>`:''}${own&&boss()?btn('offerEdit',o.id,'Edit','textish'):''}</li>`}
function offers(t){
  const c=sails(t),mine=(t.offers||[]).map(o=>{const n=offerNow(o);return n&&n!==o?{...n,on:o.on}:n}).filter(o=>o&&live_(o));
  if(!boss()){const a=mine.filter(o=>o.on!==false);return a.length?`<section class="menu offers"><h2>Offers from ${esc(who(t.owner).name)}</h2><p>Ask before you book, because an offer may not cover this sailing.</p><ul>${a.map(o=>offerRow(o,true)).join('')}</ul></section>`:''}
  const found=c?FEED.list.filter(o=>plain(c.provider).includes(plain(o.line))&&live_(o)&&(!o.sails||!c.start||c.start<=o.sails)):[],has=id=>mine.some(o=>o.id===id),own=mine.filter(o=>!ourOffer(o)&&!FEED.list.some(f=>f.id===o.id));
  return`<section class="menu offers"><h2>Offers for the group</h2><p>${found.length?'Turn on the ones everyone should see. This list checks itself every day, last on '+fd(FEED.on,{month:'long',day:'numeric',year:'numeric'})+'. None is confirmed for your sailing, so ask before you book.':'Add a coupon or deal, then turn it on for everyone to see.'}</p><ul>${own.map(o=>offerRow(o,o.on!==false,true)).join('')}${found.map(o=>offerRow(o,has(o.id))).join('')}</ul>${btn('offerEdit','','Add your own','soft','plus')}</section>`}

const SH={
item({id}){
  const t=T(),it=t.items.find(i=>i.id===id);if(!it)return'';
  const own=boss(),ids=sharers(t,it).filter(p=>isIn(t,p)),act=it.kind==='activity';
  const onThis=`<div class="onThis"><span class="grow"><b>${ids.length?esc(ids.map(nameOf).join(', ')):'Nobody yet'}</b><small>${it.kind==='cruise'?'Sailing':act?'Going':'On this booking'}</small></span>${me()?`<label class="row tight"><span>Count me in</span>${toggle(t,it)}</label>`:''}</div>`;
  return head(it.name)+(it.img?`<div class="shot tall">${photo(it.img)}</div>`:pic('item|'+it.id,it,it.name,'lead'))+(it.desc?`<p class="desc ${it.desc.length>320?'cut':''}">${esc(it.desc)}</p>${it.desc.length>320?'<button type="button" class="textBtn more" data-a="more" aria-expanded="false">Read the full description</button>':''}`:'')+(act?onThis:'')+`<dl class="spec">${[...(act?[['Price',itemTotal(it)!=null&&priceLabel(it)],['Child price',it.kid&&money(it.kid)],['How long',it.sub],['Activity level',it.level]]:[['Type',KIND[it.kind][1]]]),['Booked with',it.provider],['Dates',it.start&&(it.start===it.end?wd(it.start):range(it.start,it.end))],[it.kind==='cruise'?'Sails at':it.kind==='flight'?'Leaves at':'Time',it.startTime],['Return leaves at',it.endTime],['Flight number',it.flightNo],[it.kind==='flight'?'Route':'Where',it.kind==='flight'?it.from+' to '+it.to:it.place||it.from],['Deposit',depText(it)],['Final payment',it.finalDue&&wd(it.finalDue)]].filter(x=>x[1]).map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
  <div class="foot2 left">${own?btn('edit',it.id,'Edit details','soft','pencil'):''}${own?btn('moreLinks',it.id,'Add a link','soft','link'):''}${own&&!act?btn('dep',it.id,hasDep(it)?'Change deposit':'Add a deposit','soft','wallet'):''}</div>${linksOf(it).length?`<ul class="linkList">${linksOf(it).map(u=>`<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ic('external-link')}<span class="grow">${esc(shortLink(u))}</span></a></li>`).join('')}</ul>`:''}${own?readNote(it):''}
  ${it.kind==='cruise'?`<h3>Your stateroom</h3>${roomPicker(t,it)}`:''}
  ${act?'':onThis}
  ${own?`<h3>${it.kind==='cruise'?'Fares per person':'Price'}</h3><div class="fields">${it.kind==='cruise'?roomFields(it.rooms)+fld('taxes',it.untaxed?'Taxes and port fees, each':'Taxes, only if not in the fares',it.taxes==null?'':it.taxes/100,'money',it.untaxed&&!it.taxes)+fld('finalDue','Final payment due',it.finalDue||'','date')+extraFields(it):fld('amount','Amount',it.price?.amount==null?'':it.price.amount/100,'money')+basis(it.price?.basis||'total',it.kind)}</div>${it.kind==='cruise'?btn('addRoom',it.id,'Add a room type','soft mt','plus'):''}<div class="foot2">${btn('confirm',it.id,it.confirmed?'Save price':'Confirm price','ink','check')}${btn('remove',it.id,'Remove booking','danger','trash-2')}</div>`:`<div class="row priceRow"><strong>${priceLabel(it)}</strong>${it.confirmed?`<span class="ok">${ic('check')}Confirmed</span>`:estTag}</div>`}`},
person({id}){
  const t=T(),q=t?.people[id];if(!q)return'';const tot=totalFor(t,id),see=boss()||id===S.me;
  return head(id===S.me?'You':who(id).name)+`<div class="chips">${[['in','In'],['maybe','Maybe'],['out','Not coming']].map(([s,l])=>`<button class="chip" data-a="setStatus" data-v="${id}|${s}" aria-pressed="${q.status===s}" ${see?'':'disabled'}>${l}</button>`).join('')}</div>${see&&q.status!=='out'?aboutBlock(t,id)+receipt(t,id)+(boss()?`${waits(t,id).map(x=>`<div class="said"><span class="grow"><b>${esc(nameOf(id))} sent ${money(x.amount)}</b><small>${esc(['Sent',howPaid(x.how),fd(x.at)].filter(Boolean).join(' '))}. Check that it arrived.</small></span><div class="foot2">${btn('got',id+'|'+x.id,'It arrived','ink','check')}${btn('notGot',id+'|'+x.id,'Not received','card2')}</div></div>`).join('')}${id===S.me?'':`<h3>Plus ones</h3><div class="fields one"><label class="fld" for="pPlus"><span>${esc(who(id).name)} can bring</span><select id="pPlus" data-p="${id}"><option value="">Same as everyone (${t.plus||'nobody'})</option>${Array.from({length:MOST+1},(_,n)=>`<option value="${n}" ${q.plus===n?'selected':''}>${n?plural(n,'guest'):'Nobody'}</option>`).join('')}</select></label></div>`}<h3>Record a payment</h3>${amounts('pay',depositLeft(t,id),tot-q.paid)}<div class="fields">${fld('pay','Amount received',depositLeft(t,id)||tot-q.paid>0?(depositLeft(t,id)||tot-q.paid)/100:'','money')}</div><div class="foot2">${btn('pay',id,'Save payment','ink','check')}${q.paid?btn('unpay',id,'Clear payments','danger'):''}</div>`:''):''}${boss()?`<h3>${id===S.me?'Your name':'Name'}</h3><div class="fields one">${fld('pName','Shown to everyone',who(id).name)}</div><div class="foot2">${btn('rename',id,'Save name','soft','check')}${id===S.me?'':btn('viewAs',id,'See what they see','soft','eye')}${keeper()&&id!==HOST?btn('pinFor',id,window.pins?.has(id)?'Change their PIN':'Set their PIN','soft','key-round'):''}${id===t.owner?'':btn('drop',id,'Remove from trip','danger','trash-2')}</div>`:''}`},
page({id}){
  const t=T(),it=t?.items.find(i=>i.id===id),r=it&&readingOf(it);if(!r)return'';
  const other=r.start&&it.start&&r.start!==it.start,ports=[...new Set(r.exc.map(x=>x.port))],more=it.kind==='cruise'?r.more||[]:[],mine=r.rooms.map(x=>({...x,room:it.rooms?.find(y=>y.id===x.id)}));
  return head('From the page')+`<p>Read from ${esc(new URL(r.url).hostname.replace(/^www\./,''))} on ${new Date(r.at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})}. What you typed stays unless you choose otherwise.</p>
  ${other?`<p class="warn">${ic('circle-alert')}<span>The page is for ${wd(r.start)}, but this booking starts ${wd(it.start)}. Its days are not added.</span></p>`:r.days.length?`<h3>Days</h3><ol class="found">${dayPlan(t,r).map(({n,d,keep})=>`<li><small>${fd(n.date)}</small><b>${esc(keep?d.place||d.note:n.place||n.note)}</b><span>${keep?'Kept yours':esc(times(n))}</span></li>`).join('')}</ol>`:''}
  ${rich(r)?'':`<dl class="spec">${[['Name',r.name],['Where',r.place],['Time',r.startTime],['Price',r.price&&money(r.price.amount)+', '+BASES[r.price.basis]?.toLowerCase()]].filter(x=>x[1]).map(([a,b])=>`<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`}
  ${mine.length?`<h3>Fares per person</h3><p class="hint tight0">The lowest fares on the page for two in a room. ${r.taxed?'Taxes and port fees are included'+(r.rooms.find(x=>x.tax)?', '+money(r.rooms.find(x=>x.tax).tax)+' each.':'.'):(r.untaxed?'They leave out taxes and port fees, so add those before you confirm.':'Taxes may be extra, so check the booking page before you confirm.')}${r.tips?` Gratuities are extra, ${money(r.tips)} each, and each person chooses whether to pay them ahead.`:''}</p><ul class="fares">${mine.map(x=>`<li>${pic('fare|'+id+'|'+x.id,x,x.room?.name||'this room','small')}<b>${esc(x.room?.name||x.id)}</b>${x.price==null?'<span>Sold out when checked</span>':x.room?.price!=null&&x.room.price!==x.price?`<span class="chips"><label class="chip"><input type="radio" name="fare_${esc(x.id)}" value="mine" checked>Keep ${money(x.room.price)}</label><label class="chip"><input type="radio" name="fare_${esc(x.id)}" value="page">Use ${money(x.price)}</label></span>`:`<span>${money(x.price)}</span>`}</li>`).join('')}</ul>`:''}
  ${more.length?`<h3>More rooms to offer</h3><p>Tick the rooms the crew can choose from. ${more.some(x=>x.price!=null)?'Fares are per person, for two in a room.':'This page shows no fares, so type them in after you add a room.'}</p>${[...new Set(more.map(x=>x.type))].map(y=>{const xs=more.map((x,i)=>[x,i]).filter(([x])=>x.type===y);return`<details><summary><b>${esc(y)}</b><small>${plural(xs.length,'room')}</small>${ic('chevron-down')}</summary>${tickAll(xs)}<ul>${xs.map(([x,i])=>{const has=it.rooms?.some(z=>z.id===x.id);return`<li><label><input type="checkbox" name="more" value="${i}" ${has?'checked disabled':''}>${pic('more|'+id+'|'+i,x,x.name,'small')}<span class="grow"><b>${esc(x.name)}</b><small>${esc(x.about)}</small></span><span class="amt">${has?'Added':x.price==null?'No fare':money(x.price)}</span></label></li>`}).join('')}</ul></details>`}).join('')}`:''}
  ${ports.length?`<h3>Excursions to offer</h3><p>Tick the ones the crew can add to their own plan. Tap a name to read about it.</p>${ports.map(p=>{const xs=r.exc.map((x,i)=>[x,i]).filter(([x])=>x.port===p);return`<details><summary><b>${esc(p||'On this page')}</b><small>${xs[0][0].date?fd(xs[0][0].date)+', ':''}${+r.totals?.[p]>xs.length?xs.length+' of '+(+r.totals[p]):xs.length}</small>${ic('chevron-down')}</summary>${tickAll(xs)}<ul>${xs.map(([x,i])=>{const has=t.items.some(y=>y.name===x.name&&y.start===x.date);return`<li class="ex"><label><input type="checkbox" name="exc" value="${i}" aria-label="Offer ${esc(x.name)}" ${has?'checked disabled':''}></label>${pic('exc|'+id+'|'+i,x,x.name,'small')}<button type="button" class="grow plain" ${x.desc?'data-a="peek" aria-expanded="false"':'disabled'}><b>${esc(x.name)}</b><small>${esc([x.dur,x.desc&&'view details'].filter(Boolean).join(', '))}</small></button><span class="amt">${has?'Added':money(x.price)||'No price'}</span>${x.desc?`<p hidden>${esc([x.desc,x.level&&'Activity level: '+x.level.toLowerCase()+'.',x.kid&&'Child price: '+money(x.kid)+'.'].filter(Boolean).join('\n'))}</p>`:''}</li>`}).join('')}</ul></details>`}).join('')}`:''}
  <div class="foot2 stickFoot">${btn('usePage',id,'Add to trip','ink','check')}${btn('item',id,'Back','soft')}</div>`},
about({id}){
  const t=T(),q=t?.people[id];if(!q)return'';if(G?.id!==id)G={id,guests:clone(guestsOf(t,id))};const self=id===S.me,max=mayBring(t,id),num=numberName(t),n=G.guests.length;
  return head(self?'You and your guests':who(id).name+' and guests')+`${sails(t)?`<div class="fields one">${fld('vifp',num[0].toUpperCase()+num.slice(1),q.vifp||'')}</div><p class="hint">${/carnival/i.test(num)?'It is in the profile of a Carnival account and on booking papers. Many people know it as the VIFP number. ':''}Leave it empty if there is none. Only ${self?(boss()?'you':'you and '+esc(who(t.owner).name)):esc(who(id).name)+' and you'} can see it.</p>`:''}
  <h3>Guests</h3>${G.guests.map((g,i)=>`<fieldset class="guest"><legend class="sr">Guest ${i+1}</legend><div class="fields">${fld('gn_'+i,'Guest '+(i+1)+' name',g.name||'')}${sails(t)?fld('gv_'+i,'Guest number, if any',g.vifp||''):''}</div><div class="row"><label class="chip"><input type="checkbox" name="baby" value="${i}" ${g.baby?'checked':''}>Under 2 years old</label>${btn('dropGuest',i,'Remove','textish')}</div></fieldset>`).join('')}
  ${n?'':`<p>${max?'Nobody added yet.':esc(self?who(t.owner).name:'You')+(self?' has not opened this trip to guests. Ask if you want to bring someone.':' can allow guests from this person’s page.')}</p>`}${n<max?btn('addGuest','',n?'Add another guest':'Add a guest','soft mt','user-plus'):''}${max?`<p class="hint">${self&&!boss()?'You can bring':'Up to'} ${plural(max,'guest')}. Their costs are added to ${self?'your':'this person’s'} total.</p>`:''}
  <p class="err" id="err" role="alert"></p><div class="foot2">${btn('saveAbout',id,'Save','ink','check')}</div>`},
dep({id}){
  const it=T()?.items.find(i=>i.id===id);if(!it)return'';const said=depSaid(it),each=it.kind==='cruise'||it.price?.basis==='per_person',flat=D_?.id===id?D_.flat:!said||said.one!=null||it.dep>0;
  return head('Deposit for '+it.name)+`<p>${each?'Each guest pays this first.':'It is split the same way as the price.'} It counts toward the total and is not added on top.</p>
  ${said?`<p class="hint">${esc(it.provider||'The page')} asks for ${said.text} per person with two in a room${said.one?'':', depending on the room'}.</p>`:''}
  ${said&&!said.one?`<div class="chips">${[['','By room'],['1','Same for everyone']].map(([v,l])=>`<button type="button" class="chip" data-a="depBy" data-v="${id}|${v}" aria-pressed="${!!v===flat}">${l}</button>`).join('')}</div>`:''}
  <div class="fields ${flat?'':'one'}">${flat?fld('depAmt',each?'Each person':'For the whole booking',it.dep>0?it.dep/100:said?.one?said.one/100:'','money'):''}${fld('depDue','Due by',it.depDue||'','date')}</div><p class="err" id="err" role="alert"></p>
  <div class="foot2">${btn('saveDep',id,'Save deposit','ink','check')}${hasDep(it)||!depSet(it)&&said?btn('noDep',id,hasDep(it)?'Remove deposit':'No deposit needed',hasDep(it)?'danger':'soft'):''}</div>`},
payWays(){const t=T(),w=t.pay||{};P_||=clone(linksToPay(t));return head('How people pay you')+`<p>Fill in the ones you use. Each becomes a button on everyone’s Costs page. Money goes straight to your account, and Getaway never holds it.</p><div class="fields">${Object.entries(WAYS).map(([k,[n,l]])=>fld('pw_'+k,n+(k==='paypal'?'.Me name':' '+l[0].toLowerCase()+l.slice(1)),w[k]||'')).join('')}</div>
  <h3>Bank and other links</h3><p>Paste a payment page from your bank or another service. People open it and send the money there.</p>${P_.map((l,i)=>`<fieldset class="guest"><legend class="sr">Link ${i+1}</legend><div class="fields one">${fld('ln_'+i,'Name on the button',l.name||'')}${fld('lu_'+i,'Link, starting with https://',l.url||'')}</div>${btn('dropPay',i,'Remove','textish')}</fieldset>`).join('')}${P_.length<5?btn('addPay','',P_.length?'Add another link':'Add a link','soft mt','link'):''}
  <p class="hint">Everyone on the trip can open these. Never put an account number, card number or password here.</p><p class="err" id="err" role="alert"></p><div class="foot2">${btn('savePayWays','','Save','ink','check')}</div>`},
offer({id}){const o=T()?.offers?.find(x=>x.id===id)||{};return head(id?'Edit offer':'Add an offer')+`<div class="fields">${fld('oName','Name',o.name||'')}${fld('oCode','Code, if it has one',o.code||'')}<label class="fld full" for="oGives"><span>What it gives</span><textarea id="oGives" rows="3">${esc(o.gives||'')}</textarea></label>${fld('oUntil','Last day to use it',o.until||'','date')}${fld('oUrl','Link',o.url||'')}</div><p class="err" id="err" role="alert"></p><div class="foot2">${btn('saveOffer',id||'','Save offer','ink','check')}${id?btn('dropOffer',id,'Delete','danger','trash-2'):''}</div>`},
fee(){const t=T();return head('Trip fee')+`<p>An extra amount each person pays, such as shirts or a shared dinner. Leave the cruise, flights and stays out, because they are already in everyone’s total.</p><div class="fields">${fld('feeAmt','Per person',t.fee/100,'money')}${fld('feeFor','What it covers',t.feeFor||'')}</div><div class="foot2">${btn('saveFee','','Save fee','ink','check')}</div>`},
newTrip(){return tripForm()},
editTrip(){return T()?tripForm(T()):''},
day({date}){
  const t=T(),d=t?.days.find(x=>x.date===date);if(!d)return'';const next=t.days[t.days.indexOf(d)+1];
  return head(fd(date,{weekday:'long',month:'long',day:'numeric'}))+`<div class="fields"><label class="fld full" for="dPlace"><span>Place</span><input id="dPlace" list="places" value="${esc(d.place||'')}" autocomplete="off" placeholder="City, port or island"></label>${fld('dNote','What is happening',d.note||'')}${fld('dArrive','Arrive',d.arrive||'')}${fld('dDepart','Leave',d.depart||'')}</div><datalist id="places">${Object.keys(PLACES).sort().map(p=>`<option value="${esc(p)}">`).join('')}</datalist><p class="hint">For a day on the ship, leave the place empty and write At sea. The map knows the places in the list.</p><div class="foot2">${btn('saveDay',date,'Save day','ink','check')}${next?btn('saveDay',date+'|next','Save, next day','soft','arrow-right'):''}</div>`},
add(){
  if(F.step==='paste')return head('Add to '+T().name)+`<form id="linkForm" novalidate><label class="paste">${ic('link')}<textarea id="url" rows="3" inputmode="url" autocomplete="off" placeholder="Paste one link, or several for the same booking" aria-label="Links">${esc(F.url||'')}</textarea></label><p class="err" id="err" role="alert"></p><button class="btn ink wide">Read the links</button></form>
   ${draft()?`<h3>Not finished</h3><div class="tries"><button data-a="resume"><span class="blank ${TINT[draft().kind]}">${ic(KIND[draft().kind][0])}</span><span class="grow"><b>${esc(draft().data.name)||KIND[draft().kind][1]}</b><small>Continue where you left off</small></span>${ic('arrow-right')}</button></div>`:''}
   <h3>Or type it in</h3><div class="chips">${Object.keys(NOUN).map(k=>`<button class="chip" data-a="manual" data-v="${k}">${ic(KIND[k][0])}${KIND[k][1]}</button>`).join('')}</div><p class="hint">${READ?'We open each page and fill in what it says. Some sites do not allow that, so you type in what is missing.':'This preview cannot open websites. It reads what is in the link itself, like dates and guests, and you type the rest. The live site will read the page.'}</p>`;
  const d=F.data;
  const k=F.kind,f=(id,l,type,miss)=>fld('i_'+id,l,d[id]==null?'':(type==='money'?d[id]/100:d[id]),type,miss&&!F.manual&&!d[id]);
  return head(F.edit?'Edit details':F.manual?'Add '+NOUN[k]:'Check the details')
  +linkBox()
  +`<div class="fields">${F.manual?'':`<label class="fld" for="i_kind"><span>Type</span><select id="i_kind">${Object.keys(NOUN).map(x=>`<option value="${x}" ${x===k?'selected':''}>${KIND[x][1]}</option>`).join('')}</select></label>`}
  ${k==='flight'?f('from','From','',1)+f('to','To','',1):f('name',k==='cruise'?'Ship':'Name','',1)}${f('provider',k==='flight'?'Airline':k==='cruise'?'Cruise line':'Booked with')}
  ${f('start',{cruise:'Sails',stay:'Check in',car:'Pick up',flight:'Leaves',activity:'Date',other:'Date, if it has one'}[k],'date')}${k==='activity'||k==='other'?'':f('end',{cruise:'Back',stay:'Check out',car:'Drop off',flight:'Returns, if round trip'}[k],'date')}
  ${f('startTime',{cruise:'Sails at',car:'Pick up at',flight:'Leaves at',stay:'Check in time'}[k]||'Starts at')}${k==='flight'?f('endTime','Return leaves at')+f('flightNo','Flight number'):k==='cruise'?f('from','Leaves from'):f('place','Where')}</div>`
  +(F.edit?'':k==='cruise'?`<h3>Staterooms, per person</h3><div class="fields">${roomFields(d.rooms)}${f('taxes',F.links.some(untaxed_)?'Taxes and port fees, each':'Taxes and port fees, if extra','money',F.links.some(untaxed_))}${f('finalDue','Final payment due','date')}</div>${btn('addRoom','','Add a room type','soft mt','plus')}${F.links.some(untaxed_)?`<p class="warn">${ic('circle-alert')}<span>${esc(d.provider||'This cruise line')} leaves taxes and port fees out of its fares. Add them from the booking page, or every total will be too low.</span></p>`:''}<p class="hint">Use the fare for two people in a room. Leave a room empty if nobody will pick it.</p>`
   :`<h3>Price</h3><div class="fields">${f('price','Amount','money',1)}${basis(d.basis,k)}</div>`)
  +`${F.edit?'':'<p class="hint">Prices stay marked as estimates until you confirm them.</p>'}<p class="err" id="err" role="alert"></p><div class="foot2">${btn('saveItem','',F.edit?'Save details':'Add to trip','ink','check')}${F.edit?btn('item',F.edit,'Back','soft'):btn('back','','Back','soft')}</div>`},
queue(){return head('Next update')+`<p>These changes are waiting here. Nothing reaches the live site until you say so in the project thread.</p><ul class="queue">${QUEUE.map(q=>{const a=Q[q.id]||{};return`<li><b>${q.name}</b><small>${q.about}</small><div class="chips"><button class="chip" data-a="verdict" data-v="${q.id}|keep" aria-pressed="${a.verdict==='keep'}">Keep it</button><button class="chip" data-a="verdict" data-v="${q.id}|change" aria-pressed="${a.verdict==='change'}">Change it</button></div>${a.verdict==='change'?`<label class="fld"><span>What should change</span><textarea id="q_${q.id}" data-note="${q.id}" rows="2">${esc(a.note||'')}</textarea></label>`:''}</li>`}).join('')}</ul><h3>Add to the queue</h3><ul class="ideas">${Object.entries(Q).filter(([k,v])=>k.startsWith('idea')&&v.text).map(([k,v])=>`<li><span class="grow">${esc(v.text)}</span><button class="round" data-a="dropIdea" data-v="${esc(k)}" aria-label="Remove">${ic('x')}</button></li>`).join('')}</ul><div class="fields one">${fld('idea','Something you want added or changed','')}</div><div class="foot2">${btn('addIdea','','Add to queue','ink','plus')}</div><p class="hint">${qdb?'Saved with this page, so Claude can read your answers.':'Saved in this browser only.'}</p>`}
};
const linksOf=it=>(Array.isArray(it.links)?it.links.map(l=>l?.url):[it.url]).filter(u=>/^https?:\/\//.test(u||''));
const shortLink=u=>{try{const x=new URL(u),p=x.pathname.split('/').filter(y=>/[a-z]{3,}[-_][a-z]/i.test(y)).at(-1)||'';return x.hostname.replace(/^www\./,'')+(p?', '+words(p).replace(/^(.{36}\S*).*/,'$1'):'')}catch{return u}};
// Full pages that were read, by link. They come from the database and are never changed here.
let R={};
const READ=window.readPage,RK=KEY+'-pages9',pulling=new Map();
if(READ)try{localStorage.removeItem(KEY+'-pages7');localStorage.removeItem(KEY+'-pages8');for(const r of JSON.parse(localStorage.getItem(RK))||[])R[readKey(r.url)]=r}catch{}
const rich=r=>r.days.length||r.rooms.length||r.exc.length||r.more?.length;
// A cruise link with no date lists its sailings instead of fares. Picking one swaps in that sailing's own link.
const noDate=r=>!!r&&!r.refused&&!r.start&&!!(r.sailings?.length||r.choices?.length);
const withYear=(a,b)=>range(a,b)+', '+(b||a).slice(0,4);
function sailPick(r,id=''){
  const near=T()?.items.find(i=>i.id===id)?.start||T()?.start||'',s=r.sailings?.length?r.sailings:null,list=s||r.choices,off=x=>near?Math.abs(daysBetween(near,x.start)):0,best=s?s.reduce((a,b)=>off(b)<off(a)?b:a):list[0],from=x=>x.price?', from '+money(x.price)+' each':'';
  return`<section class="sailPick"><h3>${s?'Which sailing?':'Which cruise?'}</h3><p>${s?'The link has no date. Pick yours, and its fares, rooms and days are read next.':'The link shows several cruises. Pick yours, and its sailings are read next.'}</p><div class="fields one"><label class="fld" for="sail"><span>${plural(list.length,s?'sailing':'cruise')}</span><select id="sail">${list.map(x=>`<option value="${esc(x.url)}" ${x===best?'selected':''}>${esc((s?withYear(x.start,x.end):x.name)+from(x))}</option>`).join('')}</select></label></div>${btn('sailing',id+'|'+r.url,s?'Use this sailing':'See its sailings','ink','ship')}</section>`}
const fresh_=(it,r)=>r&&!r.refused&&!noDate(r)&&!(it.read||[]).includes(readKey(r.url))&&(rich(r)||(r.place&&!it.place)||(r.price&&!it.price));
const readingOf=it=>{const a=linksOf(it).map(u=>R[readKey(u)]).filter(r=>r&&!r.refused);return a.find(r=>fresh_(it,r))||a.find(rich)};
const unread=it=>fresh_(it,readingOf(it));
// Reads one page on the test site, then offers what it found. Nothing typed is replaced.
// Fares here are per person for two in a room, so that is what the page is asked for, plus the price for someone alone.
const forTwo=(u,n)=>/(^|\.)carnival\.com\//i.test(u.replace(/^https?:\/\//,''))?u.replace(/([?&]numGuests=)\d+/i,(m,a)=>a+n):u;
async function pull(url){
  const k=readKey(url);if(!READ||R[k]||pulling.get(k)==='busy')return;pulling.set(k,'busy');show();
  try{const two=forTwo(url,2),one=forTwo(url,1),[p,p1]=await Promise.all([READ(two),one===url&&two===url?null:READ(one).catch(()=>null)]),r=R[k]=fromPlan(p,url,new Date().toISOString(),p1);pulling.delete(k);
    try{localStorage.setItem(RK,JSON.stringify(Object.values(R).filter(x=>!x.refused).slice(-5)))}catch{}
    if(picSync())save();const l=F?.links?.find(x=>x.url===url);if(l){keep();fromPage(l,r)}else if(!sheet&&T()?.items.some(i=>unread(i)))toast('The page has been read. Open the booking to review it.')}
  catch(e){pulling.set(k,String(e?.message||'The page could not be read.'))}
  show()}
// Adds pictures from pages already read. They replace nothing, so they do not wait for a review.
function picSync(){
  let n=0;const put=(x,a)=>{if(x&&a?.length&&!x.pics?.length){x.pics=a;n++}},tell=(x,r)=>{if(x)for(const k of['desc','level','kid'])if(r[k]&&x[k]!==r[k]){x[k]=r[k];n++}};
  for(const t of S.trips)for(const it of t.items)for(const u of linksOf(it)){
    const r=R[readKey(u)];if(!r||r.refused)continue;put(it,r.pics);tell(it,r);if(r.untaxed&&!it.untaxed&&it.kind==='cruise'){it.untaxed=true;n++}
    for(const x of[...r.rooms,...(r.more||[])]){const y=it.rooms?.find(y=>y.id===x.id);if(!y)continue;put(y,x.pics);
      const v={tax:x.price!=null&&y.price===x.price&&(!r.start||r.start===it.start)?x.tax:null,tips:x.tips,ins:x.ins,dep:x.dep};if(v.tax!=null){v.solo=x.solo;v.fees=x.fees}for(const k in v)if(v[k]!=null&&JSON.stringify(y[k])!==JSON.stringify(v[k])){y[k]=v[k];n++}}
    if(!r.start||r.start===it.start)for(const x of r.days)if(x.place)put(t.days.find(d=>d.date===x.date&&plain(portName(d.place))===plain(x.place)),x.pics);
    for(const x of r.exc)if(x.url){const i=t.items.find(i=>i.kind==='activity'&&i.url===x.url);put(i,x.pics);tell(i,x)}}
  return n}
// Once per visit, reads the links of the open trip that this device has not read yet.
let caught=false;
function catchUp(){if(!READ||caught||traveler()||!T())return;caught=true;(async()=>{for(const u of T().items.filter(i=>i.kind!=='activity').flatMap(linksOf).slice(0,8))await pull(u);if(picSync()){save();paint()}})()}
function show(){if(T())paint();if(sheet&&(sheet.k==='item'||sheet.k==='add'))paintSheet()}
function fromPage(l,r){const d=F.data;for(const f of FIELDS)if(r[f]&&l.given?.[f]&&d[f]===l.given[f]&&F.from[f]===l.site){d[f]=r[f];}
  F.clash.push(...mergeLink(d,F.from,r,l.site,F.edit?'Saved before':'Typed in'));l.page=true;if(F.edit)return;
  if(r.price&&d.price==null){d.price=r.price.amount;d.basis=r.price.basis}for(const x of r.rooms){const y=d.rooms.find(q=>q.id===x.id);if(y&&y.price==null&&x.price!=null)y.price=x.price}}
const dayPlan=(t,r)=>r.days.map(n=>{const d=t.days.find(x=>x.date===n.date);return{n,d,keep:!!d&&!!(d.place||d.note)&&!(plain(d.place)===plain(n.place)&&(n.place||/at sea/i.test(d.note)))&&!(n.note&&/\bat sea\b/i.test(d.place+' '+d.note))}});
const tickAll=xs=>xs.length>2?'<button type="button" class="textBtn" data-a="tickAll">Tick all '+xs.length+'</button>':'';
const readNote=it=>{const nd=linksOf(it).map(u=>R[readKey(u)]).find(noDate),r=readingOf(it);if(nd&&(!r||noDate(r)))return sailPick(nd,it.id);if(r)return`<div class="fromPage"><span class="grow"><b>${unread(it)?'The full page has been read':'Full page added'}</b><small>${esc(listed([r.days.length&&plural(r.days.length,'day'),r.rooms.length&&plural(r.rooms.filter(x=>x.price!=null).length,'fare'),r.more?.length&&plural(r.more.length,'named room'),r.exc.length&&plural(r.exc.length,'excursion')].filter(Boolean))||'Details found')}</small></span>${btn('page',it.id,unread(it)?'Review and add':'Look again',unread(it)?'ink':'soft')}</div>`;
  if(!linksOf(it).length)return'';if(READ){const p=linksOf(it).map(u=>pulling.get(readKey(u))).filter(Boolean);if(p.includes('busy'))return'<p class="hint" role="status">Reading the page. This can take a few seconds.</p>';if(p.length)return`<div class="fromPage"><span class="grow"><b>The page was not read</b><small>${esc(p[0])}</small></span>${btn('again',it.id,'Try again','soft')}</div>`;if(linksOf(it).some(u=>R[readKey(u)]&&!R[readKey(u)].refused))return''}return linksOf(it).every(u=>R[readKey(u)]?.refused)?`<p class="hint">${esc(R[readKey(linksOf(it)[0])].note||'This site did not let us read the page, so its details are typed in by hand.')}</p>`:'<p class="hint">The full page has not been read yet. Write “read my links” in the project thread and its details will show up here.</p>'};
const listed=a=>a.length>1?a.slice(0,-1).join(', ')+' and '+a.at(-1):a[0];
const FIELD={name:'name',from:'starting place',to:'destination',place:'place',start:'first date',end:'last date',startTime:'time',guests:'number of guests'};
const linkSays=l=>{const k=readKey(l.url),r=R[k],p=pulling.get(k);if(p==='busy')return'Reading the page';if(noDate(r))return r.sailings?.length?'Page read: pick a sailing below':'Page read: pick a cruise below';if(r&&!r.refused){const a=[r.start&&'the dates',r.price&&'the price',r.days.length&&plural(r.days.length,'day'),r.rooms.some(x=>x.price!=null)&&plural(r.rooms.filter(x=>x.price!=null).length,'fare'),r.more?.length&&plural(r.more.length,'named room'),r.exc.length&&plural(r.exc.length,'excursion')].filter(Boolean);return a.length?'Page read: '+listed(a):'Page read, but it holds no trip details'}
  const got=l.got.length?'Only the link gave details: '+listed(l.got):'No details in the link itself';return r?.refused?r.note||'This site does not let us read its pages. '+got:p?p+' '+got:l.got.length?'Gave '+listed(l.got):got};
const untaxed_=l=>!!R[readKey(l.url)]?.untaxed;
const linkBox=()=>`<section class="links"><h3>Links for this booking</h3>${F.links.length?`<ul class="linkList">${F.links.map((l,i)=>`<li>${ic('link')}<span class="grow"><b>${esc(shortLink(l.url))}</b><small>${esc(linkSays(l))}</small></span><button class="round" data-a="dropLink" data-v="${i}" aria-label="Remove ${esc(shortLink(l.url))}">${ic('x')}</button></li>`).join('')}</ul>`:''}
  <form id="moreForm" class="more" novalidate><input id="more" type="text" inputmode="url" autocomplete="off" aria-label="Another link" placeholder="${F.links.length?'Paste another link':'Paste a link'}"><button class="btn soft">Add</button></form><p class="err" id="linkErr" role="alert"></p>
  ${F.links.map(l=>R[readKey(l.url)]).filter(noDate).slice(0,1).map(r=>sailPick(r)).join('')}
  ${F.clash.map((c,i)=>`<div class="clash"><p><b>Which ${FIELD[c.f]} is right?</b></p><div class="chips">${[['mine',c.mine,c.by],['theirs',c.theirs,c.site]].map(([k,v,by])=>`<button class="chip" data-a="choose" data-v="${i}|${k}" aria-pressed="${String(F.data[c.f])===String(v)}"><span>${esc(c.f==='start'||c.f==='end'?wd(v):v)}<small>${esc(by)}</small></span></button>`).join('')}</div></div>`).join('')}
  ${F.links.length?`<p class="hint">${READ?'Days and excursions are added in the next step. Type in anything the page leaves out.':'Only what is written in a link is filled in. This preview cannot open the pages, so type in the rest.'}</p>`:''}</section>`;
const head=h=>`<div class="grab" aria-hidden="true"></div><header class="sheetHead"><h2 id="sheetTitle">${esc(h)}</h2><button class="round" data-a="close" aria-label="Close">${ic('x')}</button></header>`;
const fld=(id,l,v='',type='',miss,hint='')=>`<label class="fld ${miss?'miss':''}" for="${id}"><span>${esc(l)}</span>${type==='money'?'<i class="cur">$</i>':''}<input id="${id}" value="${esc(v)}" ${type==='money'?'inputmode="decimal" class="cash"':type==='date'?'type="date"':''} ${miss?'placeholder="Type it in"':hint?`placeholder="${esc(hint.replace(/\$/g,''))}"`:''} autocomplete="off"></label>`;
const roomFields=rs=>rs.map(r=>(r.own?fld('rn_'+r.id,'Room type',r.name):'')+fld('rp_'+r.id,r.own?'Fare':r.name,r.price==null?'':r.price/100,'money')).join('');
const readRooms=rs=>rs.forEach(r=>{if($('#rp_'+r.id)){const c=cents(val('rp_'+r.id));if(c!==r.price){delete r.tax;delete r.fees;delete r.solo}r.price=c}if($('#rn_'+r.id))r.name=val('rn_'+r.id)||'Room'});
const known_=t=>Object.keys(S.people).filter(p=>p!==S.me&&!t?.people[p]);
const asks=t=>`${known_(t).length?`<fieldset class="asks"><legend>People you added before</legend>${known_(t).map(p=>`<label class="chip"><input type="checkbox" name="ask" value="${p}">${face(p)}${esc(who(p).name)}</label>`).join('')}</fieldset>`:''}<div class="fields one"><label class="fld" for="names"><span>${known_(t).length?'New people':'Names'}</span><input id="names" autocomplete="off" placeholder="Separate names with commas"></label></div><fieldset class="asks"><legend>Add them as</legend><label class="chip"><input type="radio" name="as" value="asked" checked>Invited</label><label class="chip"><input type="radio" name="as" value="in">Already in</label></fieldset>`;
const tripForm=t=>head(t?'Edit trip':'New trip')+`<div class="fields">${fld('nName','Trip name',t?.name||'')}${fld('nPlace','Where',t?.place||'')}${fld('nStart','First day',t?.start||'','date')}${fld('nEnd','Last day',t?.end||'','date')}</div><fieldset class="pics"><legend>Cover photo</legend>${COVERS.map(p=>`<label><input type="radio" name="cover" value="${p}" ${p===(t?.img||'coast')?'checked':''}>${photo(p,p)}</label>`).join('')}</fieldset>${t?'':asks()}<p class="err" id="err" role="alert"></p><div class="foot2">${btn('saveTrip',t?.id||'',t?'Save trip':'Create trip','ink')}${t?btn('dropTrip',t.id,'Delete trip','danger','trash-2'):''}</div>`;
const BASES={total:'Whole booking, split evenly',per_person:'Per person',per_night:'Per night, split evenly',per_day:'Per day, split evenly'};
const basis=(b,kind)=>`<label class="fld" for="basis"><span>This price is</span><select id="basis">${Object.entries(BASES).filter(([v])=>v===b||v==='total'||v==='per_person'||(v==='per_night'&&kind==='stay')||(v==='per_day'&&kind==='car')).map(([v,l])=>`<option value="${v}" ${v===b?'selected':''}>${l}</option>`).join('')}</select></label>`;
const cents=v=>{const n=parseFloat(String(v??'').replace(/[$,\s]/g,''));return Number.isFinite(n)&&n>=0?Math.round(n*100):null};
const val=id=>document.getElementById(id)?.value.trim()??'';

// Queue answers live in the artifact's database when it is there, so they can be read back later.
let Q={},qdb=null;
try{Q=JSON.parse(localStorage.getItem(KEY+'-q'))||{}}catch{}
const putQ=(id,v)=>{if(v)Q[id]=v;else delete Q[id];try{localStorage.setItem(KEY+'-q',JSON.stringify(Q))}catch{}const d=qdb?.doc('queue/'+id);(v?d?.set(v):d?.delete())?.catch?.(()=>toast('That answer did not save. Try again.'));bar()};
(async()=>{try{const db=await window.claude?.use?.('db');if(!db)return;db.collection('queue').onSnapshot(s=>{qdb=db;const o={};s.docs.forEach(d=>o[d.id]=d.data());if(!s.metadata?.fromCache)Q=o;bar();if(sheet?.k==='queue'&&!$('#sheet').contains(document.activeElement))paintSheet()},()=>{})}catch{}})();

(async()=>{try{const db=await window.claude?.use?.('db');db?.collection('offers').onSnapshot(s=>{if(!s.metadata?.fromCache)takeFeed(s.docs.find(d=>d.id==='feed')?.data())},()=>{})}catch{}})();
(async()=>{try{const db=await window.claude?.use?.('db');db?.collection('readings').onSnapshot(s=>{if(s.metadata?.fromCache)return;const o={};s.docs.forEach(d=>{const r=d.data();if(typeof r.url==='string'&&/^https:/.test(r.url)&&['rooms','days','exc'].every(k=>Array.isArray(r[k]))&&r.days.every(x=>isoDate(x.date))&&r.rooms.every(x=>/^\w+$/.test(x.id)))o[readKey(r.url)]=r});R=o;if(T()){paint();if(sheet&&sheet.k!=='page')paintSheet()}},()=>{})}catch{}})();

const NAV=[['home','house','Trip'],['plan','list-checks','Plan'],['days','calendar-days','Days'],['crew','users','Crew'],['share','receipt-text','Costs']];
const helloAs=()=>role&&role!=='host'?`<p class="hello">Hello, ${esc(who(S.me).name)}</p>`:'';
function nav(){
  const mine=mineTrips();
  $('#nav').innerHTML=`<div class="brand">Getaway${helloAs()}</div>${role&&role!=='host'?'':`<button class="btn sunny newBtn" data-a="newTrip">${ic('plus')}New trip</button>`}<div class="sideTrips">${mine.length?'<h2>Trips</h2>':''}${mine.map(t=>`<button data-a="trip" data-v="${t.id}" ${t.id===T()?.id?'aria-current="true"':''}>${photo(t.img)}<span><b>${esc(t.name)}</b><small>${range(t.start,t.end)}</small></span></button>`).join('')}</div><div class="tabs"><i class="lens still"></i>${NAV.map(([k,i,l])=>`<button data-a="go" data-v="${k}" ${k===screen?'aria-current="page"':''}>${ic(i)}<span>${l}</span></button>`).join('')}${keeper()&&T()?`<button class="only" data-a="go" data-v="pins" ${screen==='pins'?'aria-current="page"':''}>${ic('send')}<span>Share</span></button>`:''}</div><button class="you" data-a="person" data-v="${S.me}" ${T()?'':'disabled'} aria-label="${esc(who(S.me).name)}">${face(S.me)}<span>${esc(who(S.me).name)}</span></button>`}
function bar(){
  const c=QUEUE.filter(q=>!Q[q.id]?.verdict).length;
  $('#viewer').innerHTML=Object.keys(PEOPLE).map(p=>`<option value="${p}" ${p===S.me?'selected':''}>${esc(who(p).name)}</option>`).join('');
  $('.sizes').innerHTML=[['fit','maximize','This screen'],['phone','smartphone','Phone'],['tablet','tablet','Tablet'],['desktop','monitor','Desktop']].map(([k,i,l])=>`<button data-a="size" data-v="${k}" aria-pressed="${k===size}" aria-label="${l}" title="${l}">${ic(i)}</button>`).join('');
  $('#doorBtn').hidden=READ_;$('#queueBtn').innerHTML=`<span>Next update</span><b>${c||'✓'}</b>`;$('#queueBtn').setAttribute('aria-label',c?`Next update, ${c} to review`:'Next update, all reviewed')}

function rolls(root){root.querySelectorAll('.num').forEach((el,i)=>{const n=+el.dataset.n,k=screen+S.me+S.trip+(root.id)+i,from=lastTotal[k];lastTotal[k]=n;if(from==null||from===n||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const t0=performance.now(),f=x=>{const p=Math.min(1,(x-t0)/260);el.textContent=p<1?money(Math.round((from+(n-from)*(1-(1-p)**3))/100)*100):money(n);if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)})}
const mark=()=>{const a=document.activeElement;return a?.id?'#'+CSS.escape(a.id):a?.dataset?.a?`[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v||'')}"]`:null};
let shown='';
function blankSlate(){
  const host=S.me===HOST,wait=store.st.state==='waiting',m=$('#main');$('#app').dataset.screen='start';$('#app').classList.remove('bare');shown='';
  m.innerHTML=`<section class="hero start">${photo('coast')}<div class="heroText"><h1>${host?'Where to first?':traveler()?'Hello, '+esc(who(S.me).name):esc(who(S.me).name)+' has no trips yet'}</h1><p>${wait?'Looking for your saved trips.':host?'Name a trip, add who is coming, then put in what you are booking.':traveler()?'You are not on a trip right now. Ask the organizer to add you.':'Add them to a trip, or switch back at the top.'}</p>${host&&!wait?btn('newTrip','','New trip','sunny','plus'):traveler()&&!wait?btn('door','','Sign out','sunny','log-out'):''}</div></section><p class="note"><span id="saved">${SAID[store.st.state]}</span> Photo from Unsplash.</p>`;nav();bar()}
function paint(){
  const t=T();if(!t)return blankSlate();
  if(screen!=='pins')saved=editPin=null;else if(!keeper())screen='home';
  const v=invited()&&screen!=='join'&&!joinDone?'join':screen;screen=v;
  const at=v+t.id+S.me+joinDone,m=$('#main'),y=at===shown?m.scrollTop:0,f=m.contains(document.activeElement)?mark():null;
  $('#app').dataset.screen=v;$('#app').classList.toggle('bare',v==='join');document.body.classList.toggle('asTraveler',!!role&&role!=='host');
  m.innerHTML=V[v](t);m.scrollTop=y;if(f)m.querySelector(f)?.focus({preventScroll:true});
  nav();lens();bar();rolls(m);maps(at===shown);shown=at;if(v==='pins')pinDots();
  const h=v==='join'?'invite':v;if(location.hash!=='#'+h)try{history.replaceState(null,'','#'+h)}catch{}
}
// The glass lens behind the open tab. It slides to a new tab, and on touch it can be dragged along the bar.
let lensAt=null;
const lensTo=(e,b)=>{e.style.width=b.offsetWidth+'px';e.style.height=b.offsetHeight+'px';e.style.transform=`translate(${b.offsetLeft}px,${b.offsetTop}px)`};
function lens(){const o=$('.only');if(o&&!o.offsetWidth&&screen==='pins')$('.tabs [data-v=crew]').setAttribute('aria-current','page');const e=$('.lens'),b=[...document.querySelectorAll('.tabs [aria-current]')].find(b=>b.offsetWidth)||$('.tabs [aria-current]');if(!e||!b){if(e)e.style.width=0;return}
  if(lensAt){e.style.cssText=lensAt;e.offsetWidth;e.classList.remove('still')}lensTo(e,b);lensAt=e.style.cssText;if(e.classList.contains('still'))requestAnimationFrame(()=>e.classList.remove('still'))}
{let grab=null;const nav=$('#nav');
nav.addEventListener('pointerdown',e=>{const t=e.target.closest('.tabs');if(!t||$('#app').clientWidth>=1080||e.button)return;grab={t,x:e.clientX,id:e.pointerId,moved:false}});
nav.addEventListener('pointermove',e=>{if(!grab||e.pointerId!==grab.id)return;if(!grab.moved&&Math.abs(e.clientX-grab.x)<8)return;
  const l=grab.t.querySelector('.lens'),box=grab.t.getBoundingClientRect(),w=l.offsetWidth,x=(e.clientX-box.left)/scale;if(!grab.moved){grab.moved=true;grab.t.setPointerCapture(e.pointerId);l.classList.add('held')}
  const at=Math.max(4,Math.min(grab.t.offsetWidth-w-4,x-w/2)),v=Math.min(.16,Math.abs(e.movementX||0)*.012);l.style.transform=`translate(${at}px,${l.style.transform.match(/,\s*([\d.]+)px/)?.[1]||5}px) scale(${1.06+v},${1.1-v})`;
  grab.to=[...grab.t.querySelectorAll('button')].filter(b=>b.offsetWidth).reduce((a,b)=>Math.abs(b.offsetLeft+b.offsetWidth/2-x)<Math.abs(a.offsetLeft+a.offsetWidth/2-x)?b:a)});
const drop=e=>{const g=grab;grab=null;if(!g?.moved)return;const l=g.t.querySelector('.lens');lensAt=l.style.cssText;l.classList.remove('held');if(e.type==='pointerup'&&g.to){const eat=x=>{x.stopPropagation();x.preventDefault()};addEventListener('click',eat,true);setTimeout(()=>{removeEventListener('click',eat,true);A.go(g.to.dataset.v)},30)}else lens()};
nav.addEventListener('pointerup',drop);nav.addEventListener('pointercancel',drop)}
// Light on glass follows the finger or mouse.
document.addEventListener('pointermove',e=>{const g=e.target.closest?.('.glass,.tabs');if(!g)return;const b=g.getBoundingClientRect();g.style.setProperty('--gx',(e.clientX-b.left)/scale+'px');g.style.setProperty('--gy',(e.clientY-b.top)/scale+'px')},{passive:true});
// Only Chromium can bend what is behind the glass, so other browsers keep the blur.
if(navigator.userAgentData?.brands?.some(b=>b.brand==='Chromium'))document.documentElement.classList.add('bend');
function maps(anim){document.querySelectorAll('[data-map]').forEach(el=>{const old=maps.last;if(anim&&old&&el.closest('.mapPane'))viewOf.set(el,old);drawMap(el,T(),anim);if(el.closest('.mapPane'))maps.last=viewOf.get(el);ro.observe(el)})}
const ro=new ResizeObserver(es=>es.forEach(e=>{if(e.target.isConnected)T()&&drawMap(e.target,T());else ro.unobserve(e.target)}));

let opener=null;
function open(k,p={}){if(!sheet)opener=mark();sheet={k,...p};paintSheet(true)}
// Anything typed but not saved survives a repaint of the same sheet.
const typed=el=>[...el.querySelectorAll('input,select,textarea')].map(x=>/radio|checkbox/.test(x.type)?x.checked!==x.defaultChecked&&[`[name="${x.name}"][value="${CSS.escape(x.value)}"]`,'checked',x.checked]:x.id&&(x.tagName==='SELECT'?!x.selectedOptions[0]?.defaultSelected:x.value!==x.defaultValue)&&['#'+CSS.escape(x.id),'value',x.value]).filter(Boolean);
function paintSheet(fresh,clean){
  const el=$('#sheet'),y=fresh?0:el.scrollTop,f=el.contains(document.activeElement)?mark():null,was=fresh||clean?[]:typed(el),html=SH[sheet.k](sheet);if(!html)return close();
  el.innerHTML=html;for(const[q,k,v]of was){const x=el.querySelector(q);if(x)x[k]=v}
  el.inert=false;$('#app').classList.add('open');$('#main').inert=$('#nav').inert=true;el.scrollTop=y;rolls(el);
  if(fresh)el.focus({preventScroll:true});else if(f)el.querySelector(f)?.focus({preventScroll:true})}
function close(){if(sheet?.k==='add')stash();sheet=F=null;const el=$('#sheet');el.style.transform='';el.inert=true;$('#app').classList.remove('open');$('#main').inert=$('#nav').inert=false;if(opener)document.querySelector(opener)?.focus({preventScroll:true})}
let tt;const toast=m=>{const e=$('#toast');e.textContent=m;e.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>e.classList.remove('on'),2600)};
const both=clean=>{save();paint();if(sheet)paintSheet(false,clean)};
const err=m=>{const e=$('#err');if(e)e.textContent=m;return false};

const DR=KEY+'-draft';
const draft=()=>{try{const x=JSON.parse(localStorage.getItem(DR));if(x?.trip!==T()?.id||!KIND[x.F?.kind])return null;x.F.links||=[];x.F.clash||=[];return x.F}catch{return null}};
const stash=()=>{if(F?.step!=='review'||F.edit)return;keep();const d=F.data;if(!(d.name||d.from||d.to||d.price!=null||F.links.length||d.rooms.some(r=>r.price!=null)))return;try{localStorage.setItem(DR,JSON.stringify({trip:T().id,F}))}catch{}};
const unstash=()=>{try{localStorage.removeItem(DR)}catch{}};
const fresh=k=>({name:'',provider:'',start:'',end:'',startTime:'',endTime:'',flightNo:'',from:'',to:'',place:'',rooms:ROOMS(),taxes:null,finalDue:'',price:null,basis:k==='flight'||k==='activity'?'per_person':'total'});
function keep(){if(F?.step!=='review'||!$('#i_provider'))return;const d=F.data;for(const k of['name','provider','start','end','startTime','endTime','flightNo','from','to','place','finalDue'])if($('#i_'+k))d[k]=val('i_'+k);if($('#i_price'))d.price=cents(val('i_price'));if($('#basis'))d.basis=val('basis');if($('#i_taxes'))d.taxes=cents(val('i_taxes'));readRooms(d.rooms)}
const uid=()=>'n'+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
// One day per date. Days nobody has edited come and go with the trip dates; edited ones stay.
function syncDays(t){
  const old=t.days,out=[];
  if(t.start)for(let i=0,n=Math.min(60,Math.max(0,daysBetween(t.start,t.end)));i<=n;i++){const date=addDays(t.start,i);out.push(old.find(d=>d.date===date)||{date,place:'',note:'',arrive:'',depart:'',auto:true})}
  for(const d of old)if(!d.auto&&!out.includes(d))out.push(d);
  t.days=out.sort((a,b)=>a.date<b.date?-1:1);t.days.forEach((d,i)=>d.day=i+1)}
function addPeople(t){
  const as=$('[name=as]:checked')?.value||'asked',ids=[...document.querySelectorAll('[name=ask]:checked')].map(c=>c.value);
  for(const raw of val('names').split(/[,;\n]/)){const name=raw.trim().slice(0,40);if(!name)continue;let id=Object.keys(S.people).find(p=>S.people[p].name.toLowerCase()===name.toLowerCase());if(!id){id=uid();S.people[id]={name,n:Math.max(...Object.values(S.people).map(p=>p.n))+1}}ids.push(id)}
  const add=[...new Set(ids)].filter(p=>!t.people[p]);add.forEach(p=>t.people[p]={status:as,paid:0,picks:{}});return add.length}
function setMate(t,cid,a,b){
  const g=p=>t.people[p].picks[cid]||=({room:null}),x=g(a);
  if(x.mate&&x.mate!=='solo'&&x.mate!==b)g(x.mate).mate=null;
  x.mate=b||null;
  if(b&&b!=='solo'){const y=g(b);if(y.mate&&y.mate!==a&&y.mate!=='solo')g(y.mate).mate=null;y.mate=a;if(y.room)x.room=y.room;else y.room=x.room}}
function takeLink(url){ // returns a message when the link was not used
  if(F.links.some(l=>l.url===url))return'That link is already here.';
  const{kind,data,got}=parseLink(new URL(url)),site=data.provider;
  F.clash.push(...mergeLink(F.data,F.from,data,site,F.edit?'Saved before':'Typed in'));F.links.push({url,site,got,given:data});const r=R[readKey(url)];if(r)fromPage(F.links.at(-1),r);else setTimeout(()=>pull(url))}
// Links of one kind make one booking. Any other kind waits its turn as a booking of its own.
function startLinks(urls){
  const kinds=urls.map(u=>parseLink(new URL(u)).kind),kind=kinds.find(k=>k!=='other')||'other';
  F={step:'review',manual:false,kind,links:[],clash:[],from:{},later:urls.filter((u,i)=>kinds[i]!==kind&&kinds[i]!=='other'),data:fresh(kind)};
  urls.forEach((u,i)=>{if(!F.later.includes(u))takeLink(u)})}
function leave(t,p){t.items.filter(i=>i.kind==='cruise').forEach(c=>pick(t,p,c.id)&&setMate(t,c.id,p,null))}
function ensureMe(t){t.people[S.me]||={status:'asked',paid:0,picks:{}}}

// Draws typed digits into the row of circles over a real number field.
function pinDots(id){for(const f of document.querySelectorAll(id?'#'+id:'.pin input')){const v=f.value,on=document.activeElement===f;f.nextElementSibling.querySelectorAll('i').forEach((e,i)=>{e.textContent=v[i]||'';e.className=v[i]?'in':on&&i===v.length?'now':''})}}
const say=(id,m)=>{const e=$('#'+id);if(e)e.textContent=m};
let checking=false;
async function tryPin(){
  const f=$('#pin'),l=f.parentElement,pin=f.value;if(pin.length<6||checking)return;checking=true;say('pinMsg','Checking');
  let r;try{r=await pins.open(pin)}catch{r={error:'The PIN could not be checked. Check your connection and try again.'}}
  const p=r.person;if(p&&!pins.finish&&!S.trips.some(t=>t.people[p])){r={error:'That PIN is right, but you are not on a trip yet.'}}
  if(r.error){l.classList.add('bad');say('pinMsg',r.error);setTimeout(()=>{l.classList.remove('bad');f.value='';checking=false;pinDots('pin')},450);return}
  l.classList.add('good');say('pinMsg','That is right. Hello, '+(r.name||who(p).name));
  setTimeout(()=>{checking=false;if(pins.finish)return pins.finish();setRole(p);S.trip=null;view(p);door(false)},1250)}
// The sign-in page. In the preview the organizer goes straight in; on the site they use their account.
function door(on){const g=$('#gate');g.hidden=!on;$('#main').inert=$('#nav').inert=on;document.body.classList.toggle('out',on);if(!on)return;const f=$('#pin');f.value='';f.parentElement.className='pin';say('pinMsg','Type your PIN');pinDots('pin');if(!pins.joining)leaveJoin()}
document.addEventListener('input',e=>{const f=e.target;if(!f.matches('.pin input'))return;f.value=f.value.replace(/\D/g,'').slice(0,6);pinDots(f.id);if(f.id==='pin')tryPin();else if(f.id==='newOwn')ownPin();else say('setMsg','Six digits for '+who(editPin).name)});
for(const n of['focusin','focusout'])document.addEventListener(n,e=>e.target.matches?.('.pin input')&&setTimeout(()=>pinDots(e.target.id)));
document.addEventListener('selectionchange',()=>{const f=document.activeElement;if(f?.matches?.('.pin input')&&f.selectionStart!==f.value.length)f.setSelectionRange(f.value.length,f.value.length)});
$('#hostBtn').addEventListener('click',()=>{if(READ){$('#hostForm').hidden=false;$('#hostBtn').hidden=true;$('#hostForm input').focus();return}setRole('host');S.me=HOST;view(HOST);door(false)});
// The page a share link opens: pick your name, make a PIN, type it once more.
let INV=null,joinAs=null,firstPin='',preview=null;
const leaveJoin=()=>{preview=null;const g=$('#gate');g.classList.remove('joining');$('#join').hidden=true;$('#pinForm').hidden=false;$('.view h1').textContent='Getaway';$('.view p').textContent='Your trip, your room and what you will pay.';$('.view img').src='img/coast.jpg'};
async function joinPage(){
  $('#gate').classList.add('joining');$('#pinForm').hidden=true;$('#join').hidden=false;joinStep('wait');
  try{INV=preview?(t=>({trip:t.name,place:t.place,start:t.start,end:t.end,img:t.img,host:who(t.owner).name,people:folk(t).filter(p=>p!==t.owner&&!pins.has(p)).map(p=>({id:p,name:who(p).name}))}))(S.trips.find(t=>t.id===preview)):await pins.invite()}catch{return joinStep('offline')}
  if(!INV)return joinStep('gone');
  $('.view h1').textContent=INV.trip;$('.view p').textContent=[INV.place,INV.start&&range(INV.start,INV.end)].filter(Boolean).join(', ');if(/^\w+$/.test(INV.img||''))$('.view img').src='img/'+INV.img+'.jpg';joinStep('who')}
function joinStep(k){
  const have=`<button type="button" class="textBtn" data-a="havePin">I already have a PIN</button>`,h=INV?.host?esc(INV.host):'Someone',steps={wait:'<p role="status">Opening your invitation</p>',
    offline:`<h2>The invitation did not open</h2><p>Check your connection, then refresh the page.</p>`,
    gone:`<h2>This link does not work anymore</h2><p>Ask the person who sent it for a new one.</p>${have}`,
    who:()=>`<h2>Hello! ${h} invited you to ${esc(INV.trip)}</h2>${INV.people.length?`<p>Which one is you?</p><div class="names">${INV.people.map(p=>`<button type="button" class="btn card2" data-a="me" data-v="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div>`:'<p>Add your name to join.</p>'}<button type="button" class="btn ${INV.people.length?'soft2':'ink'}" data-a="notListed">${INV.people.length?'My name is not here':'Add my name'}</button>${have}`,
    name:`<h2>What is your name?</h2><form id="joinName" novalidate><label class="fld"><span>Shown to everyone on the trip</span><input id="jName" maxlength="40" autocomplete="name"></label><p class="err" id="joinErr" role="alert"></p><div class="foot2"><button class="btn ink">Next</button>${btn('joinList','','Back','card2')}</div></form>`},x=steps[k];
  $('#join').innerHTML=typeof x==='function'?x():x;if(k==='name')$('#jName').focus()}
function joinPin(){firstPin='';$('#join').innerHTML=`<h2>Hello, ${esc(joinAs.name)}</h2><label class="pin" for="newOwn"><span class="sr">Your new 6-digit PIN</span><input id="newOwn" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-describedby="joinMsg"><span class="dots" aria-hidden="true">${'<i></i>'.repeat(6)}</span></label><p id="joinMsg" role="status">Make a six-digit PIN</p><button type="button" class="textBtn" data-a="joinList">That is not me</button>`;$('#newOwn').focus();pinDots('newOwn')}
const easy=pin=>/^(\d)\1+$/.test(pin)||'01234567890'.includes(pin)||'09876543210'.includes(pin);
async function ownPin(){
  const f=$('#newOwn'),l=f.parentElement,pin=f.value;if(pin.length<6||checking)return;
  const again=(m,shake)=>{checking=true;if(shake)l.classList.add('bad');say('joinMsg',m);setTimeout(()=>{l.classList.remove('bad');f.value='';checking=false;pinDots('newOwn')},shake?450:260)};
  if(!firstPin){if(easy(pin))return again('That one is easy to guess. Pick another.',1);firstPin=pin;return again('Type it once more')}
  if(pin!==firstPin){firstPin='';return again('Those two did not match. Make your PIN again.',1)}
  checking=true;say('joinMsg','Saving your PIN');let r;try{r=preview?await claimHere(pin):await pins.claim(joinAs.id||null,joinAs.id?null:joinAs.name,pin)}catch{r={error:'Your PIN was not saved. Check your connection and try again.'}}
  if(r.error){firstPin='';checking=false;return again(r.error+' Make your PIN again.',1)}
  l.classList.add('good');say('joinMsg','You are in, '+(r.name||joinAs.name)+'. Remember your PIN for next time.');
  setTimeout(()=>{checking=false;if(!preview)return pins.finish();leaveJoin();setRole(r.person);S.trip=null;view(r.person);door(false)},1700)}
// The artifact has no server, so there the same steps run on its own trips.
async function claimHere(pin){const t=S.trips.find(t=>t.id===preview);let id=joinAs.id;if(!id){if(folk(t).some(p=>who(p).name.toLowerCase()===joinAs.name.toLowerCase()))return{error:'That name is already on the trip.'};id=uid()}
  const r=await pins.set(id,pin);if(r.error)return r;if(!joinAs.id){S.people[id]={name:joinAs.name,n:Math.max(...Object.values(S.people).map(p=>p.n))+1};t.people[id]={status:'asked',paid:0,picks:{}};save()}return{person:id,name:joinAs.name}}
async function savePin(){
  const p=editPin,pin=val('setPin');if(pin.length<6)return say('setMsg','A PIN needs six digits');
  if(easy(pin)){$('#setPin').value='';$('#setPin').focus();pinDots('setPin');return say('setMsg','That one is easy to guess. Pick another.')}
  say('setMsg','Saving');let r;try{r=await pins.set(p,pin)}catch{r={error:'The PIN was not saved. Try again.'}}
  if(r.error)return say('setMsg',r.error);saved={p,pin,show:false};editPin=null;paint();toast(who(p).name+' has a PIN now')}
const A={
  about(p){G=null;open('about',{id:p||S.me})},
  addGuest(){takeGuests();if(G.guests.length<mayBring(T(),G.id))G.guests.push({name:''});paintSheet();$('#gn_'+(G.guests.length-1))?.focus()},
  dropGuest(i){takeGuests();G.guests.splice(+i,1);const v=$('#vifp')?.value;paintSheet(false,true);if($('#vifp'))$('#vifp').value=v},
  saveAbout(p){
    takeGuests();const t=T(),q=t.people[p],num=val('vifp').replace(/\s+/g,''),bad=x=>x&&!/^[A-Za-z0-9-]{4,20}$/.test(x);
    if(G.guests.some(g=>!g.name))return err('Add a name for each guest, or remove the empty one.');
    if([num,...G.guests.map(g=>(g.vifp||'').replace(/\s+/g,''))].some(bad))return err('A guest number has only letters and digits.');
    if($('#vifp'))q.vifp=num;const had=guestsOf(t,p).length;q.guests=G.guests.map(g=>({name:g.name,...(g.vifp&&{vifp:g.vifp.replace(/\s+/g,'')}),...(g.baby&&{baby:true})}));
    if(q.guests.length&&!had)leave(t,p);G=null;close();save();paint();toast('Details saved')},
  plusAll(n){T().plus=+n;both()},
  noFee(){const t=T(),was=t.fee;t.fee=0;save();paint();toast('Trip fee of '+money(was)+' removed')},
  dep(id){D_=null;open('dep',{id})},
  depBy(v){const[id,f]=v.split('|'),due=val('depDue');D_={id,flat:!!f};paintSheet(false,true);$('#depDue').value=due},
  saveDep(id){const it=T().items.find(i=>i.id===id),due=val('depDue'),amt=$('#depAmt'),a=amt?cents(amt.value):null,each=it.kind==='cruise'||it.price?.basis==='per_person',most=it.kind==='cruise'?Math.max(0,...it.rooms.map(r=>r.price||0)):itemTotal(it)||0;
    if(amt&&!a)return err('Type the deposit amount.');if(a&&most&&a>most)return err('The deposit is more than '+(each?'one person pays for this.':'the whole booking costs.'));if(due&&it.start&&due>it.start)return err('The deposit is due after this booking starts.');
    if(amt){it.dep=a;delete it.depRoom}else{it.depRoom=true;delete it.dep}it.depDue=due;D_=null;close();save();paint();toast('Deposit saved. Everyone sees what is due first.')},
  noDep(id){const it=T().items.find(i=>i.id===id),had=hasDep(it);it.dep=0;delete it.depRoom;it.depDue='';D_=null;close();save();paint();toast(had?'Deposit removed':'No deposit for '+it.name)},
  amt(v){const[id,a]=v.split('|'),x=$('#'+id);x.value=a/100;x.dispatchEvent(new Event('input',{bubbles:true}))},
  addPay(){takePay();P_.push({id:uid(),name:'',url:''});paintSheet(false,true);$('#ln_'+(P_.length-1))?.focus()},
  dropPay(i){takePay();P_.splice(+i,1);paintSheet(false,true)},
  payNow(){A.go('share');requestAnimationFrame(()=>$('.payMe')?.scrollIntoView({block:'center'}))},
  payWays(){P_=null;open('payWays')},
  savePayWays(){const w={};takePay();P_=P_.filter(l=>l.name||l.url);for(const l of P_){
      if(l.url&&!/^[a-z][\w+.-]*:/i.test(l.url))l.url='https://'+l.url;
      if(!okLink(l)||/\s/.test(l.url))return err('Check the link'+(l.name?' for '+l.name:'')+'. It should start with https:// and open a payment page.');
      if(/\d{7,}/.test(l.name.replace(/[\s-]/g,'')))return err('That name looks like an account number. Everyone on the trip can see it, so use a name such as My bank.');
      l.name=(l.name||siteOf(l.url)).slice(0,40)}
    for(const k in WAYS){const v=WAYS[k][2](val('pw_'+k)).trim();if(!v)continue;if(k!=='zelle'&&!/^[\w.-]{1,40}$/.test(v))return err('Check the '+WAYS[k][0]+' name. It has only letters, digits, dots and dashes.');w[k]=v.slice(0,80)}T().pay=w;T().payLinks=P_;P_=null;close();save();paint();toast('Saved')},
  async copyZelle(){payHow='zelle';try{await navigator.clipboard.writeText(T().pay.zelle);toast('Copied. Paste it into Zelle')}catch{toast('Copy it from the button')}},
  sent(){const a=cents(val('payAmt'));if(!a)return toast('Enter the amount you sent');(me().sent||=[]).push({id:uid(),amount:a,how:payHow||'other',at:today()});payHow='';save();paint();toast(who(T().owner).name+' will be asked to confirm it')},
  unsend(id){const q=me();q.sent=q.sent.filter(x=>x.id!==id||x.done);save();paint()},
  got(v){const[p,id]=v.split('|'),q=T().people[p],x=q.sent.find(x=>x.id===id);if(!x||x.done)return;x.done='got';q.paid+=x.amount;both(true);toast('Payment saved')},
  notGot(v){const[p,id]=v.split('|'),x=T().people[p].sent.find(x=>x.id===id);if(x&&!x.done)x.done='no';both(true)},
  offerOn(id){const t=T(),a=t.offers||=[],o=a.find(x=>x.id===id),f=FEED.list.find(x=>x.id===id);if(f)t.offers=o?a.filter(x=>x!==o):[...a,{...clone(f),found:true}];else if(o)o.on=o.on===false;save();paint();toast((f?!o:o.on)?'Everyone on the trip can see it':'Only you can see it')},
  offerEdit(id){open('offer',{id})},
  saveOffer(id){const t=T(),u=val('oUrl'),o={name:val('oName').slice(0,80),code:val('oCode').slice(0,40),gives:val('oGives').slice(0,300),until:val('oUntil'),url:u};if(!o.name)return err('Give the offer a name.');if(u&&!/^https:\/\/\S+$/.test(u))return err('The link should start with https://');const old=(t.offers||=[]).find(x=>x.id===id);if(old)Object.assign(old,o);else t.offers.push({id:uid(),...o,on:false});close();save();paint();toast(old?'Offer saved':'Offer added. Turn it on to show everyone')},
  dropOffer(id){const t=T();t.offers=t.offers.filter(x=>x.id!==id);close();save();paint()},
  async copyCode(c){try{await navigator.clipboard.writeText(c);toast('Code copied')}catch{toast('The code is '+c)}},
  door(){if(READ&&traveler())return pins.close();close();setRole(null);joinDone=false;screen='home';S.me=HOST;paint();door(true)},
  cal(n){calOff+=+n;paint()},
  editPin(p){editPin=p||null;if(p)saved=null;paint();$('#setPin')?.focus();pinDots()},
  pinFor(p){close();screen='pins';A.editPin(p)},
  rollPin(){let x;do{x=String(crypto.getRandomValues(new Uint32Array(1))[0]%1e6).padStart(6,'0')}while(/(\d)\1\1/.test(x));$('#setPin').value=x;pinDots('setPin');say('setMsg','Save it to use it')},
  async dropPin(p){try{await pins.clear(p)}catch{return say('setMsg','The PIN was not turned off. Try again.')}editPin=null;paint();toast(who(p).name+' can make a new PIN from the link')},
  async shareLink(){const u=links[T().id],t=T(),m=`Hi! This is our trip, ${t.name}. Open the link, pick your name and make your own PIN.`;if(!u)return;try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)return await navigator.share({title:t.name,text:m,url:u})}catch(e){if(e?.name==='AbortError')return}try{await navigator.clipboard.writeText(m+' '+u);toast('Message and link copied')}catch{$('#link')?.select();toast('Copy the link from the box')}},
  async copyLink(){try{await navigator.clipboard.writeText(links[T().id]);toast('Link copied')}catch{$('#link')?.select();toast('Copy the link from the box')}},
  async newLink(){await getLink(T().id,true);paint();toast('New link made. The old one no longer works')},
  tryJoin(){const id=T().id;close();door(true);preview=id;joinPage()},
  me(p){joinAs={id:p,name:INV.people.find(x=>x.id===p)?.name};joinPin()},
  notListed(){joinAs=null;joinStep('name')},
  joinList(){joinStep('who')},
  havePin(){leaveJoin();$('#pin').focus()},
  showPin(){saved.show=!saved.show;paint()},
  async copyPin(){const m=`Hi ${who(saved.p).name}, your Getaway PIN is ${saved.pin}. Open the trip page and type it at the top left.`;try{await navigator.clipboard.writeText(m);toast('Message copied')}catch{saved.show=true;paint();toast('Copying is blocked here, so the PIN is shown instead')}},
  go(v){joinDone=false;screen=v;if(v!=='days')day=null;close();paint()},
  trip(v){S.trip=v;day=null;calOff=0;screen='home';joinDone=false;save();paint()},
  day(v){day=v?+v:null;screen='days';paint()},
  stop(v){const d=T().days.find(d=>findPlace(d.place)===v);if(screen==='days'){day=d&&day!==d.day?d.day:null;paint()}else{day=d?.day||null;screen='days';paint()}},
  item(v){F=null;open('item',{id:v});const it=T().items.find(i=>i.id===v);if(READ&&it&&boss()&&!(it.kind==='activity'&&it.read?.length))linksOf(it).forEach(u=>{if(!pulling.has(readKey(u)))pull(u)})},
  again(id){linksOf(T().items.find(i=>i.id===id)).forEach(u=>{pulling.delete(readKey(u));pull(u)})},person(v){open('person',{id:v})},fee(){open('fee')},queue(){open('queue')},newTrip(){open('newTrip')},editTrip(){open('editTrip')},editDay(v){open('day',{date:v})},close,
  join(){screen='join';paint()},
  mine(){A.trip(S.trips.find(x=>isIn(x,S.me)).id)},
  add(v){F={step:'paste'};open('add');if(v)A.manual(v)},
  manual(k){const t=T();F={step:'review',manual:true,kind:k,links:[],clash:[],from:{},data:{...fresh(k),start:k==='other'||k==='activity'?'':t.start||'',end:k==='other'||k==='activity'?'':t.end||''}};paintSheet(true)},
  edit(id){const it=T().items.find(i=>i.id===id);F={step:'review',manual:true,edit:id,kind:it.kind,clash:[],from:{},links:linksOf(it).map(url=>{const{data,got}=parseLink(new URL(url));return{url,site:data.provider,got}}),data:{...fresh(it.kind),...clone(it)}};if(it.kind==='flight'&&it.end===it.start)F.data.end='';open('add')},
  page(id){open('page',{id})},
  usePage(id){
    const t=T(),it=t.items.find(i=>i.id===id),r=readingOf(it),same=!r.start||!it.start||r.start===it.start;let fares=false;
    for(const x of r.rooms){const room=it.rooms?.find(y=>y.id===x.id);if(!room)continue;if(x.soldOut)room.about='Sold out when checked';if(x.price!=null&&room.price!==x.price&&(room.price==null||$(`[name="fare_${x.id}"]:checked`)?.value==='page')){delete room.tax;delete room.fees;delete room.solo;room.price=x.price;fares=true}}
    for(const b of document.querySelectorAll('[name=more]:checked:not(:disabled)')){const x=r.more[b.value];it.rooms.push({id:x.id,name:x.name,about:x.about||x.type,price:x.price,own:true,pics:x.pics||[]});if(x.price!=null)fares=true}
    if(same&&r.due&&it.kind==='cruise'&&!it.finalDue)it.finalDue=r.due;
    if(fares)it.confirmed=false;
    for(const k of['name','place','startTime'])if(!it[k]&&r[k]&&!(k==='place'&&it.kind==='cruise'))it[k]=r[k];
    if(r.price&&!it.price&&it.kind!=='cruise')it.price={...r.price};
    if(same){
      for(const{n,d,keep}of dayPlan(t,r)){if(keep)continue;if(!d)t.days.push({...n,auto:false});else{for(const k of['place','note','arrive','depart'])if(!d[k]&&!(k==='note'&&d.place)&&n[k])d[k]=n[k];d.auto=false}}
      const ds=r.days.map(d=>d.date).sort();if(ds.length){if(!t.start||ds[0]<t.start)t.start=ds[0];if(!t.end||ds.at(-1)>t.end)t.end=ds.at(-1)}syncDays(t)}
    let n=0;for(const b of document.querySelectorAll('[name=exc]:checked:not(:disabled)')){const x=r.exc[b.value];t.items.push({id:uid()+n++,kind:'activity',name:x.name,sub:x.dur,provider:r.provider,place:x.port,from:'',to:'',start:x.date,end:x.date,startTime:'',endTime:'',flightNo:'',links:x.url?[{url:x.url}]:[],url:x.url,read:[readKey(x.url)],confirmed:false,pics:x.pics||[],price:x.price==null?null:{amount:x.price,basis:'per_person'}})}
    picSync();
    it.read=[...new Set([...(it.read||[]),readKey(r.url)])];close();screen=r.days.length?'days':'plan';day=null;save();paint();toast('Added from the page')},
  look(ref){
    const[k,id,x]=ref.split('|'),t=T(),it=t.items.find(i=>i.id===id),r=it&&readingOf(it);
    const[o,name]=k==='day'?(d=>[d,d.place])(t.days.find(d=>d.date===id)):k==='item'?[it,it.name]:k==='room'?(y=>[y,y.name])(it.rooms.find(y=>y.id===x)):k==='fare'?[r.rooms.find(y=>y.id===x),it.rooms?.find(y=>y.id===x)?.name||'Stateroom']:(y=>[y,y.name])(r[k][x]);
    const a=okPics(o),v=$('#pics');if(!a.length)return;
    v.innerHTML=`<header><h2 id="picsTitle">${esc(name)}</h2><button class="round" data-a="lookEnd" aria-label="Close pictures">${ic('x')}</button></header><div class="reel" tabindex="0" aria-label="Pictures">${a.map((u,i)=>`<figure>${far(u,name+', '+(isPlan(u)?'floor plan':'picture '+(i+1)))}<figcaption>${isPlan(u)?'Floor plan, ':''}${i+1} of ${a.length}</figcaption></figure>`).join('')}</div>${a.length>1?`<footer><button class="round back" data-a="reel" data-v="-1" aria-label="Previous picture">${ic('chevron-right')}</button><button class="round" data-a="reel" data-v="1" aria-label="Next picture">${ic('chevron-right')}</button></footer>`:''}`;
    v.showModal()},
  peek(v,b){const p=b.closest('li').querySelector('p');p.hidden=!p.hidden;b.setAttribute('aria-expanded',!p.hidden)},
  more(v,b){const on=b.previousElementSibling.classList.toggle('cut');b.setAttribute('aria-expanded',!on);b.textContent=on?'Read the full description':'Show less'},
  tickAll(v,b){const a=[...b.closest('details').querySelectorAll('input:not(:disabled)')],on=a.some(x=>!x.checked);a.forEach(x=>x.checked=on);b.textContent=on?'Clear all':'Tick all '+a.length},
  lookEnd(){$('#pics').close()},
  reel(n){const e=$('#pics .reel');e.scrollBy({left:n*e.clientWidth,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},
  moreLinks(id){A.edit(id);$('#more')?.focus()},
  sailing(v){
    const i=v.indexOf('|'),id=v.slice(0,i),old=v.slice(i+1),url=val('sail');if(!/^https:/.test(url))return;
    if(id){const it=T().items.find(x=>x.id===id),s=R[readKey(old)]?.sailings?.find(x=>x.url===url);it.links=linksOf(it).map(u=>({url:readKey(u)===readKey(old)?url:u}));it.url=it.links[0].url;
      if(s){const t=T();it.start=s.start;it.end=s.end||s.start;if(!t.start||s.start<t.start)t.start=s.start;if(!t.end||it.end>t.end)t.end=it.end;syncDays(t)}save();paint();pull(url);paintSheet();return}
    keep();const at=F.links.findIndex(l=>readKey(l.url)===readKey(old));if(at<0)return;const l=F.links.splice(at,1)[0];
    for(const f of FIELDS)if(F.from[f]===l.site){F.data[f]='';delete F.from[f]}F.clash=F.clash.filter(c=>c.site!==l.site);const m=takeLink(url);paintSheet(false,true);if(m)$('#linkErr').textContent=m},
  dropLink(i){keep();const l=F.links.splice(+i,1)[0];F.clash=F.clash.filter(c=>c.site!==l.site||F.links.some(x=>x.site===l.site));paintSheet()},
  choose(v){keep();const[i,k]=v.split('|'),c=F.clash[i];F.data[c.f]=c[k];paintSheet(false,true)},
  resume(){F=draft();paintSheet(true)},
  back(){stash();F={step:'paste',url:F.links.map(l=>l.url).join('\n')};paintSheet(true)},
  addRoom(id){const r={id:uid(),name:'',about:'',price:null,own:true};if(id)T().items.find(i=>i.id===id).rooms.push(r);else{keep();F.data.rooms.push(r)}paintSheet();$('#rn_'+r.id)?.focus()},
  saveItem(){
    keep();const d=F.data,t=T(),k=F.kind;
    if(k==='flight'){if(!d.from||!d.to)return err('Add where the flight goes from and to.');d.name=d.from+' to '+d.to;d.sub=d.end&&d.end!==d.start?'Round trip':'One way';if(!d.end)d.endTime=''}
    if(!d.name)return err(k==='cruise'?'Add the ship name.':'Add a name so everyone knows what this is.');
    if(!d.start&&k!=='other')return err(F.links.some(l=>noDate(R[readKey(l.url)]))?'Pick a sailing above, or type its first date.':'Add the first date.');
    if(k==='activity'||k==='other')d.end='';
    if(d.end&&d.end<d.start)return err('The last date is before the first one.');
    const info={name:d.name,sub:d.sub||'',provider:d.provider,place:k==='flight'||k==='cruise'?'':d.place,from:k==='flight'||k==='cruise'?d.from:'',to:k==='flight'?d.to:'',start:d.start,end:d.end||d.start,startTime:d.startTime,endTime:k==='flight'?d.endTime:'',flightNo:k==='flight'?d.flightNo:'',links:F.links.map(l=>({url:l.url})),url:F.links[0]?.url||''},later=F.later||[];
    const old=F.edit&&t.items.find(i=>i.id===F.edit);
    if(old){if(linksOf(old).join()!==info.links.map(l=>l.url).join()){delete old.pics;delete old.desc;delete old.level;delete old.kid}Object.assign(old,info)}
    else{const it={id:uid(),kind:k,...info,confirmed:false};
      if(k==='cruise'){it.rooms=d.rooms.filter(r=>!r.own||r.price!=null||r.name!=='Room');it.taxes=d.taxes||null;it.finalDue=d.finalDue}else it.price=d.price==null?null:{amount:d.price,basis:d.basis};
      t.items.push(it);unstash()}
    if(!t.place)t.place=d.place||(k==='cruise'?(d.sub||'').replace(/^\d+-(day|night) /,''):'')||'';
    if(d.start&&(!t.start||d.start<t.start))t.start=d.start;if(info.end&&(!t.end||info.end>t.end))t.end=info.end;syncDays(t);picSync();
    if(k==='cruise'&&d.from){const b=t.days.find(x=>x.date===d.start&&x.auto);if(b)Object.assign(b,{place:d.from,note:'Boarding day',depart:d.startTime,auto:false})}
    F=null;close();screen='plan';save();paint();toast(old?'Details saved':d.name+' added');const got=t.items.find(i=>i.name===info.name&&i.start===info.start&&unread(i));if(got&&!later.length)open('page',{id:got.id});if(later.length){startLinks(later);open('add')}},
  confirm(id){const it=T().items.find(i=>i.id===id);if(it.kind==='cruise'){readRooms(it.rooms);it.rooms=it.rooms.filter(r=>!r.own||r.price!=null||r.name!=='Room');it.taxes=cents(val('taxes'))||null;{const a=cents(val('tipDay')),b=cents(val('tipSuite')),d=cents(val('third'));for(const[k,x,y]of[['tipDay',a,lineRate(it)],['tipSuite',b,lineRate(it,true)],['third',d]])if(x==null||(y&&x===y*100))delete it[k];else it[k]=x;delete it.tips}it.ins=cents(val('ins'));it.finalDue=val('finalDue');it.confirmed=it.rooms.some(r=>r.price!=null)}else{const a=cents(val('amount'));it.price=a==null?null:{amount:a,basis:val('basis')};it.confirmed=a!=null}both(true);toast(it.confirmed?'Price confirmed. Everyone’s total is updated.':'Saved, but the price is still missing.')},
  remove(id){const t=T(),i=t.items.findIndex(x=>x.id===id),it=t.items[i];t.items.splice(i,1);for(const p in t.people)delete t.people[p].picks[id];close();save();paint();toast(it.name+' removed')},
  toggle(id){const t=T(),it=t.items.find(i=>i.id===id);ensureMe(t);const p=t.people[S.me].picks,on=joins(t,S.me,it);if(it.kind==='activity')p[id]=!on;else if(on){if(it.kind==='cruise')setMate(t,id,S.me,null);p[id]=false}else delete p[id];both()},
  room(v){const[c,r]=v.split('|'),t=T();ensureMe(t);const p=t.people[S.me].picks,k=p[c]||={room:null},m=k.mate;if(m&&m!=='solo'&&k.room!==r){setMate(t,c,S.me,null);toast('You and '+who(m).name+' are no longer sharing')}k.room=r;both()},
  extra(v){const[c,x]=v.split('|'),t=T();ensureMe(t);const k=t.people[S.me].picks[c];if(!k)return;if(k[x])delete k[x];else k[x]=true;both()},
  mate(v){const[c,m]=v.split('|');setMate(T(),c,S.me,m);both()},
  yes(){const t=T(),c=t.items.find(i=>i.kind==='cruise');if(c&&c.rooms.some(r=>r.price!=null)&&joins(t,S.me,c)&&!pick(t,S.me,c.id)?.room){toast('Pick a stateroom first');$('#main .rooms')?.scrollIntoView({block:'center',behavior:'smooth'});return}ensureMe(t);t.people[S.me].status='in';joinDone=true;screen='join';save();paint()},
  status(v){ensureMe(T());T().people[S.me].status=v;screen='home';save();paint();toast('Marked as maybe. Your picks are saved.')},
  setStatus(v){const[p,s]=v.split('|'),t=T();if(s==='out')leave(t,p);t.people[p].status=s;if(s==='out')close();both()},
  pay(p){const a=cents(val('pay'));if(!a)return toast('Enter an amount');T().people[p].paid+=a;both(true);toast('Payment saved')},
  unpay(p){T().people[p].paid=0;both(true)},
  saveFee(){const t=T(),a=cents(val('feeAmt'));if(a==null)return toast('Enter an amount');t.fee=a;t.feeFor=val('feeFor');close();save();paint()},
  saveTrip(id){const n=val('nName'),a=val('nStart'),b=val('nEnd');if(!n)return err('Give the trip a name.');if(b&&!a)return err('Add the first day too.');if(b&&b<a)return err('The last day is before the first one.');
    const old=id&&S.trips.find(t=>t.id===id),t=old||{id:uid(),owner:S.me,fee:0,feeFor:'',days:[],items:[],people:{[S.me]:{status:'in',paid:0,picks:{}}}};
    Object.assign(t,{name:n,place:val('nPlace'),start:a,end:b||a,img:$('[name=cover]:checked').value});syncDays(t);
    if(old){close();save();paint();return toast('Trip saved')}
    addPeople(t);S.trips.push(t);S.trip=t.id;day=null;joinDone=false;screen='home';close();save();paint();toast(n+' created')},
  dropTrip(id){const i=S.trips.findIndex(t=>t.id===id),n=S.trips[i].name;S.trips.splice(i,1);S.trip=mineTrips()[0]?.id||null;screen='home';day=null;close();save();paint();toast(n+' deleted')},
  addPeople(){const n=addPeople(T());if(!n)return toast('Type a name first');save();paint();toast(people(n)+' added')},
  rename(p){const n=val('pName').slice(0,40);if(!n)return toast('Type a name first');S.people[p].name=n;both(true);toast('Name saved')},
  drop(p){const t=T(),n=who(p).name;leave(t,p);delete t.people[p];if(p!==HOST&&!S.trips.some(x=>x.people[p]))delete S.people[p];close();save();paint();toast(n+' removed')},
  viewAs(p){const t=T().id;view(p);S.trip=t;paint();toast('Viewing as '+who(p).name+'. Switch back at the top.')},
  saveDay(v){const[date,next]=v.split('|'),t=T(),i=t.days.findIndex(d=>d.date===date),d=t.days[i];if(val('dPlace')!==(d.place||''))delete d.pics;Object.assign(d,{place:val('dPlace'),note:val('dNote'),arrive:val('dArrive'),depart:val('dDepart')});d.auto=!(d.place||d.note||d.arrive||d.depart);const after=t.days[i+1]?.date;syncDays(t);save();paint();if(next&&after)open('day',{date:after});else{close();toast('Day saved')}},
  size(v){size=v;bar();fit()},
  verdict(v){const[i,x]=v.split('|');putQ(i,{...(Q[i]||{}),verdict:x});paintSheet()},
  addIdea(){const x=val('idea');if(!x)return toast('Type what you want first');putQ('idea-'+uid(),{text:x});paintSheet()},
  dropIdea(v){putQ(v,null);paintSheet()}
};
function view(p){S.me=p;joinDone=false;day=null;screen='home';close();save();paint()}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return;e.preventDefault();
  if('sure'in b.dataset&&!b.classList.contains('armed')){const s=b.querySelector('span'),l=s.textContent;b.classList.add('armed');s.textContent='Tap again to '+l[0].toLowerCase()+l.slice(1);setTimeout(()=>{b.classList.remove('armed');s.textContent=l},4000);return}
  A[b.dataset.a]?.(b.dataset.v||'',b)});
document.addEventListener('toggle',e=>{const k=e.target.dataset?.fold;if(k!=null)OPEN[e.target.open?'add':'delete'](k)},true);
document.addEventListener('submit',e=>{e.preventDefault();if(e.target.id==='pinForm')return tryPin();if(e.target.id==='newPin')return savePin();if(e.target.id==='hostForm')return;if(e.target.id==='joinName'){const n=val('jName');if(!n){const x=$('#joinErr');x.textContent='Type your name first.';return}joinAs={id:null,name:n};return joinPin()}if(e.target.id==='peopleForm')return A.addPeople();if(e.target.id==='moreForm'){
    const urls=findLinks(val('more')),say=m=>{const x=$('#linkErr');if(x)x.textContent=m};if(!urls.length)return say('That does not look like a link. It should start with https://');
    const odd=urls.map(u=>parseLink(new URL(u)).kind).find(k=>k!=='other'&&k!==F.kind);
    if(odd&&F.kind!=='other')return say('That link is for '+NOUN[odd]+', so add it as its own booking.');
    keep();if(odd)F.kind=odd;let m;for(const u of urls)m=takeLink(u)||m;const box=$('#more');box.value='';paintSheet(false,true);$('#more').focus({preventScroll:true});return say(m||'')}
  const urls=findLinks(val('url'));if(!urls.length)return err('That does not look like a link. It should start with https://');startLinks(urls);paintSheet(true)});
addEventListener('pagehide',()=>{if(sheet?.k==='add')stash()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&sheet?.k==='add')stash()});
document.addEventListener('input',e=>{if(!/^pay(Amt)?$/.test(e.target.id))return;const a=cents(e.target.value)||0;document.querySelectorAll('.amts .chip').forEach(c=>{const[id,x]=c.dataset.v.split('|');if(id===e.target.id)c.setAttribute('aria-pressed',+x===a)});if(e.target.id==='pay')return;document.querySelectorAll('[data-pay]').forEach(l=>l.href=payUrl(T(),l.dataset.pay,a))});
document.addEventListener('click',e=>{const l=e.target.closest('[data-pay]');if(l)payHow=l.dataset.pay;else if(e.target.closest('[data-bank]'))payHow='other'});
document.addEventListener('change',e=>{const x=e.target;if(x.id==='pPlus'){const q=T().people[x.dataset.p];if(x.value==='')delete q.plus;else q.plus=+x.value;return both(true)}if(x.id==='viewer')view(x.value);if(x.id==='trip')A.trip(x.value);if(x.id==='i_kind'){keep();F.kind=x.value;F.data.basis=fresh(x.value).basis;paintSheet(false,true)}if(x.dataset.note)putQ(x.dataset.note,{...Q[x.dataset.note],note:x.value})});
let mend;document.addEventListener('error',e=>{const i=e.target;if(!i.matches?.('img[data-far]'))return;BAD.add(i.getAttribute('src'));(i.closest('figure,.pic')||i).remove();if($('#pics').open&&!$('#pics figure'))$('#pics').close();clearTimeout(mend);mend=setTimeout(()=>T()&&paint(),300)},true);
document.addEventListener('keydown',e=>{if($('#pics').open){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();A.reel(e.key==='ArrowRight'?1:-1)}return}if(e.key==='Escape'&&sheet)close();if(e.key==='Tab'&&sheet){const f=[...$('#sheet').querySelectorAll('a[href],button,input,select,textarea')].filter(x=>!x.disabled);if(!f.length)return;if(e.shiftKey&&(document.activeElement===f[0]||document.activeElement===$('#sheet'))){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}});
addEventListener('hashchange',()=>{const h=location.hash.slice(1),k=h==='invite'?'join':h;if(V[k]&&k!==screen&&(k!=='pins'||keeper())){screen=k;joinDone=false;paint()}});

// Phone sheet: drag down from the top to dismiss, by distance or by a flick.
{let y0=null,t0,dy=0;const el=$('#sheet');
el.addEventListener('pointerdown',e=>{if(!e.target.closest('.grab,.sheetHead')||e.target.closest('button')||$('#app').clientWidth>=700)return;y0=e.clientY;t0=e.timeStamp;dy=0;el.setPointerCapture(e.pointerId);el.style.transition='none'});
el.addEventListener('pointermove',e=>{if(y0==null)return;dy=(e.clientY-y0)/scale;el.style.transform=`translateY(${dy>0?dy:dy/6}px)`});
const end=e=>{if(y0==null)return;const v=dy/Math.max(1,e.timeStamp-t0);y0=null;el.style.transition='';if(dy>120||v>.5)close();else el.style.transform=''};
el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end)}

const SIZES={phone:[390,844],tablet:[834,1112],desktop:[1360,850]};
function fit(){const f=$('#frame'),s=$('#stage'),z=SIZES[size];f.className=size;if(!z){scale=1;f.style.cssText='';return}scale=Math.min(1,(s.clientWidth-24)/z[0],(s.clientHeight-24)/z[1]);f.style.cssText=`width:${z[0]}px;height:${z[1]}px;transform:translate(-50%,-50%) scale(${scale})`}
new ResizeObserver(fit).observe($('#stage'));new ResizeObserver(()=>{lensAt=null;const e=$('.lens');e?.classList.add('still');lens()}).observe($('#app'));

// Saved trips can be edited outside this page, so only well-formed ones are used.
const okId=x=>/^[\w-]{1,40}$/.test(x),okTrip=t=>t&&typeof t.name==='string'&&Array.isArray(t.items)&&Array.isArray(t.days)&&t.people&&typeof t.people==='object'&&okId(t.owner)&&/^\w+$/.test(t.img||'x')&&Object.entries(t.people).every(([p,q])=>okId(p)&&q&&typeof q.picks==='object'&&q.picks)&&t.items.every(i=>i&&typeof i.name==='string'&&okId(i.id)&&KIND[i.kind]&&/^\w*$/.test(i.img||'')&&(i.kind!=='cruise'||(Array.isArray(i.rooms)&&i.rooms.every(r=>r&&okId(r.id)))))&&t.days.every(d=>d&&isoDate(d.date));
function setDoc(k,v){
  const[c,id]=k.split('/');
  if(c==='people'){if(!v){if(id===HOST||!S.people[id])return false;delete S.people[id];return true}if(!okId(id)||typeof v.name!=='string'||!v.name.trim())return false;S.people[id]={name:v.name,n:+v.n||0};return true}
  const i=S.trips.findIndex(t=>t.id===id);
  if(!v){if(i<0)return false;S.trips.splice(i,1);return true}
  v.id=id;if(!okId(id)||!okTrip(v))return false;
  for(const q of Object.values(v.people)){if('guests'in q)q.guests=(Array.isArray(q.guests)?q.guests:[]).filter(g=>g&&typeof g.name==='string');if('sent'in q)q.sent=(Array.isArray(q.sent)?q.sent:[]).filter(x=>x&&okId(x.id)&&Number.isInteger(x.amount)&&x.amount>0&&isoDate(x.at))}
  if('payLinks'in v)v.payLinks=linksToPay(v);for(const i of v.items){for(const k of['dep'])if(k in i&&!(Number.isInteger(i[k])&&i[k]>=0))delete i[k];if(i.depDue&&!isoDate(i.depDue))i.depDue=''}
  if('offers'in v)v.offers=(Array.isArray(v.offers)?v.offers:[]).filter(o=>o&&okId(o.id)&&typeof o.name==='string');
  if(v.names){for(const[p,q]of Object.entries(v.names))if(okId(p)&&typeof q?.name==='string'&&q.name.trim())S.people[p]={name:q.name,n:+q.n||0};delete v.names}if(i<0)S.trips.push(v);else S.trips[i]=v;return true}
const store=makeStore({key:KEY,setDoc,
  getDocs(){const o={};if(READ){S.trips.forEach(t=>o['trips/'+t.id]={...t,names:Object.fromEntries(Object.keys(t.people).filter(p=>S.people[p]).map(p=>[p,S.people[p]]))});return o}S.trips.forEach(t=>o['trips/'+t.id]=t);for(const p in S.people)if(p!==HOST||S.people[p].name!=='Alain')o['people/'+p]=S.people[p];return o},
  onChange(moved){if(moved){fill();keepLocal();paint();if(sheet)paintSheet()}else if(!T())paint();catchUp()},
  onStatus(s){const e=$('#saved');if(e)e.textContent=SAID[s];if(!T())paint();if(s==='failed')toast('Not saved with the page yet. It is kept in this browser.')}});
if(traveler()&&(window.pass||S.people[role])){S.people[role]||={name:window.pass?.name||'You',n:1};S.me=role;fill()}else if(role!=='host')S.me=HOST;
if(pins.joining)joinPage();
const h=location.hash.slice(1);if(V[h])screen=h;if(h==='invite')screen='join';
paint();fit();if(!role)door(true);
window.pins?.onChange(()=>{if(screen==='pins'&&!editPin)paint()});
}
