// Runs the planner outside the artifact, on the Getaway sites: sign-in, saving to the account, and the page reader.
// In the artifact, window.claude already exists and this file does nothing.
if(!window.claude&&/(^|\.)pages\.dev$|^getaway\.ajdapp\.org$|^localhost$/.test(location.hostname)){
const API='https://mgehamvbkugwctdcmqcp.supabase.co',KEY='sb_publishable_36ZFrrvF0SALg27Pg2RKBA_U59eJTF-',WHO='getaway-user',PASS='getaway-pass',ROLE='getaway-v5-role';
// A traveler who typed a PIN holds a pass: the token the server gave them, their id and their name.
let pass=null;try{pass=JSON.parse(localStorage.getItem(PASS))}catch{}if(!pass?.token||!/^[\w-]{1,40}$/.test(pass.person||''))pass=null;
let joinKey=new URLSearchParams(location.search).get('join');if(pass&&joinKey){joinKey=null;history.replaceState(null,'',location.pathname+location.hash)}
try{pass?sessionStorage.setItem(ROLE,pass.person):sessionStorage.removeItem(ROLE)}catch{}window.pass=pass;
document.documentElement.classList.add('site');
let sbReady;const loaded=new Promise(r=>sbReady=r);let sb,user=null,letIn;const inside=new Promise(r=>letIn=r);
const forget=()=>{for(const k of Object.keys(localStorage))if(k.startsWith('getaway-v5')||k===WHO||k===PASS)localStorage.removeItem(k)};
const gate=()=>document.getElementById('gate'),tell=m=>{const e=document.getElementById('gateMsg');if(e)e.textContent=m};
function enter(u){
  const was=localStorage.getItem(WHO);if(was&&was!==u.id){forget();localStorage.setItem(WHO,u.id);location.reload();return}
  localStorage.setItem(WHO,u.id);user=u;gate().hidden=true;document.body.classList.remove('out');window.asHost?.();letIn()}
addEventListener('DOMContentLoaded',async()=>{
  document.querySelector('#bar>b').textContent='Getaway';
  if(!pass){window.door?.(true)}
  document.getElementById('signOut').onclick=async()=>{await sb?.auth.signOut();forget();location.reload()};
  try{const m=await import('https://esm.sh/@supabase/supabase-js@2.49.1');sb=m.createClient(API,KEY)}catch{document.getElementById('hostForm').hidden=false;return tell('Sign-in could not load. Check your connection and refresh.')}
  if(pass){sbReady();letIn();return}
  if(joinKey){sbReady();return}
  document.getElementById('hostForm').onsubmit=async e=>{
    e.preventDefault();e.stopPropagation();const f=e.target,b=f.querySelector('button');b.disabled=true;tell('Signing in');
    const{data,error}=await sb.auth.signInWithPassword({email:f.email.value.trim(),password:f.password.value});b.disabled=false;
    if(error)return tell(/invalid/i.test(error.message)?'That email and password do not match.':error.message);tell('');f.password.value='';enter(data.user)};
  // The reset email may only link to the development site, whose admin page has the form for a new password.
  document.getElementById('forgot').onclick=async e=>{
    const f=document.getElementById('hostForm'),email=f.email.value.trim();if(!email||!f.email.checkValidity()){f.email.focus();return tell('Type your email first, then tap Forgot password.')}
    e.target.disabled=true;tell('Sending the email');const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:'https://getaway-crew-2-dev.pages.dev/admin/'});e.target.disabled=false;
    tell(error?'The email was not sent: '+error.message:'If that email has an account, a reset link is on its way. Set the new password there, then come back here to sign in.')};
  sbReady();const{data}=await sb.auth.getSession();if(data.session)enter(data.session.user);else tell('');
  sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&user){user=null;gate().hidden=false;tell('Please sign in again.')}})});

// The same small interface the artifact's database has. Each trip is one of the account's own trip rows.
const rows=new Map(),listeners=[];let round=0,writing=0,seen=null;
const fail=e=>{throw{code:'unavailable',message:e.message}};
async function poll(){
  if(pass)return pollPass();
  if(!user||writing)return;const mine=round,ask=c=>sb.from('getaway_trips').select(c).eq('owner_id',user.id).not('cruise_details->planner','is',null);
  // Trips are only downloaded again when one of them has changed.
  const head=await ask('id,updated_at');peopleSeen();if(head.error||mine!==round||writing)return;const now=head.data.map(r=>r.id+r.updated_at).sort().join();if(now===seen)return;
  const{data,error}=await ask('id,updated_at,planner:cruise_details->planner');
  if(error||mine!==round||writing)return; // something was saved meanwhile, so this answer is old
  seen=now;rows.clear();const docs=data.map(r=>{rows.set(r.planner.id,{id:r.id,at:r.updated_at,was:JSON.stringify(r.planner)});return{id:r.planner.id,data:()=>r.planner}});
  listeners.forEach(f=>f({metadata:{fromCache:false},docs}))}
const write=fn=>async v=>{round++;writing++;try{const{error}=await fn(v);if(error)fail(error)}finally{writing--;round++}};
// Travelers save their answers while the organizer edits. Their newer answers and anyone who joined are carried into the organizer's copy.
const same=(a,b)=>canon(a)===canon(b),canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
function blend(was,mine,now){
  const v=JSON.parse(JSON.stringify(mine));
  for(const[p,q]of Object.entries(now.people)){const old=was.people[p];if(!old&&!v.people[p]){v.people[p]=q;if(now.names?.[p])(v.names||={})[p]=now.names[p]}
    else if(old&&v.people[p]){for(const k of['status','picks','guests','vifp'])if(!same(q[k],old[k])){if(q[k]===undefined)delete v.people[p][k];else v.people[p][k]=q[k]}
      // Payments people reported: theirs may be added or taken back, but one the organizer has answered stays answered.
      const m=v.people[p].sent||[],was_=(old.sent||[]).map(x=>x.id),n=q.sent||[],out=[...m.filter(x=>x.done||n.some(y=>y.id===x.id)||!was_.includes(x.id)),...n.filter(y=>!m.some(x=>x.id===y.id)&&!was_.includes(y.id))];if(out.length)v.people[p].sent=out}}
  return v}
async function call(fn,args){const{data,error}=await sb.rpc(fn,args);if(error)throw{code:'unavailable',message:error.message};return data}
const leave=()=>{forget();try{sessionStorage.removeItem(ROLE)}catch{}location.reload()};
async function pollPass(){
  if(writing)return;const mine=round;let r;try{r=await call('getaway_pin_trips',{p_token:pass.token,p_seen:seen})}catch{return}
  if(r.error==='signed_out')return leave();if(mine!==round||writing||!r.trips)return;
  seen=r.seen;listeners.forEach(f=>f({metadata:{fromCache:false},docs:r.trips.map(t=>({id:t.id,data:()=>t}))}))}
let PINS={},told=()=>{};
async function peopleSeen(){if(pass||!user)return;try{const r=await call('getaway_pin_list');if(!same(r,PINS)){PINS=r;told()}}catch{}}
const SAY={wait:'Too many tries. Wait 15 minutes, then try again.',wrong:'That PIN is not right. Check it and try again.',no_trip:'That PIN is right, but you are not on a trip right now.',weak:'That one is easy to guess. Pick another.',other_pin:'Pick a different PIN.',
  taken:'Someone already made a PIN for that name. Ask the organizer to reset it if it was not you.',link:'This link does not work anymore. Ask for a new one.',name:'Type your name first.',same_name:'That name is already on the trip. Pick it from the list, or add your last name.',full:'This trip is full.',no_person:'Save the trip first, then try again.'};
const plainly=r=>r.error?{error:SAY[r.error]||'That did not work. Try again.'}:r;
const hold=r=>{if(r.token){const v=JSON.stringify({token:r.token,person:r.person,name:r.name});forget();localStorage.setItem(PASS,v)}return plainly(r)};
window.pins={
  onChange(f){told=f},has:p=>!!PINS[p],when:p=>PINS[p]?.at||'',used:p=>PINS[p]?.used||'',
  async open(pin){await loaded;return hold(await call('getaway_pin_open',{p_pin:pin}))},
  async set(p,pin){const r=plainly(await call('getaway_pin_set',{p_person:p,p_pin:pin}));await peopleSeen();return r},
  async clear(p){await call('getaway_pin_clear',{p_person:p});await peopleSeen()},
  async link(trip,fresh){const k=await call('getaway_share_link',{p_trip:trip,p_new:!!fresh});return k?location.origin+location.pathname.replace(/index\.html$/,'')+'?join='+k:''},
  joining:!!joinKey,
  async invite(){await loaded;return call('getaway_invite',{p_key:joinKey})},
  async claim(person,name,pin){return hold(await call('getaway_invite_claim',{p_key:joinKey,p_person:person,p_name:name,p_pin:pin}))},
  finish(){location.replace(location.pathname)},
  async close(){try{await loaded;await call('getaway_pin_close',{p_token:pass.token})}catch{}leave()}};
const db={
  doc(path){const id=path.split('/')[1];return{
    set:write(async v=>{
      if(pass){const r=await call('getaway_pin_save',{p_token:pass.token,p_trip:v.id,p_status:v.people[pass.person]?.status,p_picks:v.people[pass.person]?.picks||{},p_about:(q=>({guests:q?.guests||[],vifp:q?.vifp,sent:q?.sent||[]}))(v.people[pass.person])});if(r.error==='signed_out')leave();seen=null;setTimeout(poll,50);return{error:r.error?{message:r.error}:null}}
      const cols=v=>({owner_id:user.id,title:(v.name.trim()||'Trip').slice(0,160),destination:v.place||'',start_date:v.start||null,end_date:v.end||null,cruise_details:{planner:v},updated_at:new Date().toISOString()});
      let row=rows.get(id);
      if(!row){row={id:crypto.randomUUID()};const r=await sb.from('getaway_trips').upsert({id:row.id,...cols(v)}).select('updated_at');if(!r.error)rows.set(id,{...row,at:r.data?.[0]?.updated_at,was:JSON.stringify(v)});return r}
      // The row is only replaced if nobody saved since it was read. Otherwise their choices are kept and it is tried again.
      for(let n=0;n<4;n++){
        const r=await sb.from('getaway_trips').update(cols(v)).eq('id',row.id).eq('updated_at',row.at).select('updated_at');if(r.error)return r;
        if(r.data.length){rows.set(id,{id:row.id,at:r.data[0].updated_at,was:JSON.stringify(v)});return r}
        const now=await sb.from('getaway_trips').select('updated_at,planner:cruise_details->planner').eq('id',row.id);if(now.error)return now;
        if(!now.data.length)return{error:{message:'This trip was deleted on another device.'}};
        v=blend(JSON.parse(row.was),v,now.data[0].planner);row={id:row.id,at:now.data[0].updated_at,was:JSON.stringify(now.data[0].planner)};seen=null;setTimeout(poll,300)}
      return{error:{message:'Busy, trying again.'}}}),
    delete:write(async()=>{if(pass||!rows.has(id))return{};const r=await sb.from('getaway_trips').delete().eq('id',rows.get(id).id);if(!r.error)rows.delete(id);return r})}},
  collection(c){return{onSnapshot(f){
    if(c==='trips'){listeners.push(f);poll();setInterval(()=>document.hidden||poll(),20000);document.addEventListener('visibilitychange',()=>document.hidden||poll())}
    // The offers list is the same for everyone and holds nothing private.
    if(c==='offers'){const get=async()=>{const{data}=await sb.from('getaway_offers').select('feed').limit(1);if(data?.[0])f({metadata:{fromCache:false},docs:[{id:'feed',data:()=>data[0].feed}]})};get().catch(()=>{});setInterval(()=>document.hidden||get().catch(()=>{}),36e5)}
    if(c==='people')setTimeout(()=>f({metadata:{fromCache:false},docs:[]}))}}}};
window.claude={use:async n=>{if(n!=='db')return null;await inside;return db}};
window.readPage=async url=>{
  await inside;const{data}=await sb.auth.getSession();
  const r=await fetch('/api/cruise-preview',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(data.session?.access_token||'')},body:JSON.stringify({url})}),j=await r.json().catch(()=>({}));
  if(!r.ok||!j.plan)throw Error(j.error||'The page could not be read right now.');return{...j.plan,warning:j.warning||j.plan.warning||''}};
}
