// Runs the planner outside the artifact, on the Getaway test site: sign-in, saving to the account, and the page reader.
// In the artifact, window.claude already exists and this file does nothing.
if(!window.claude&&/(^|\.)pages\.dev$|^localhost$/.test(location.hostname)){
const API='https://mgehamvbkugwctdcmqcp.supabase.co',KEY='sb_publishable_36ZFrrvF0SALg27Pg2RKBA_U59eJTF-',WHO='getaway-user';
document.documentElement.classList.add('site');
let sb,user=null,letIn;const inside=new Promise(r=>letIn=r);
const forget=()=>{for(const k of Object.keys(localStorage))if(k.startsWith('getaway-v5')||k===WHO)localStorage.removeItem(k)};
const gate=()=>document.getElementById('gate'),tell=m=>{const e=document.getElementById('gateMsg');if(e)e.textContent=m};
function enter(u){
  const was=localStorage.getItem(WHO);if(was&&was!==u.id){forget();localStorage.setItem(WHO,u.id);location.reload();return}
  localStorage.setItem(WHO,u.id);user=u;gate().hidden=true;letIn()}
addEventListener('DOMContentLoaded',async()=>{
  gate().hidden=false;
  document.getElementById('signOut').onclick=async()=>{await sb?.auth.signOut();forget();location.reload()};
  try{const m=await import('https://esm.sh/@supabase/supabase-js@2.49.1');sb=m.createClient(API,KEY)}catch{return tell('Sign-in could not load. Check your connection and refresh.')}
  gate().querySelector('form').onsubmit=async e=>{
    e.preventDefault();e.stopPropagation();const f=e.target,b=f.querySelector('button');b.disabled=true;tell('Signing in');
    const{data,error}=await sb.auth.signInWithPassword({email:f.email.value.trim(),password:f.password.value});b.disabled=false;
    if(error)return tell(/invalid/i.test(error.message)?'That email and password do not match.':error.message);tell('');f.password.value='';enter(data.user)};
  // The reset email may only link to the development site, whose admin page has the form for a new password.
  document.getElementById('forgot').onclick=async e=>{
    const f=gate().querySelector('form'),email=f.email.value.trim();if(!email||!f.email.checkValidity()){f.email.focus();return tell('Type your email first, then tap Forgot password.')}
    e.target.disabled=true;tell('Sending the email');const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:'https://getaway-crew-2-dev.pages.dev/admin/'});e.target.disabled=false;
    tell(error?'The email was not sent: '+error.message:'If that email has an account, a reset link is on its way. Set the new password there, then come back here to sign in.')};
  const{data}=await sb.auth.getSession();if(data.session)enter(data.session.user);else{tell('');gate().querySelector('input').focus()}
  sb.auth.onAuthStateChange(ev=>{if(ev==='SIGNED_OUT'&&user){user=null;gate().hidden=false;tell('Please sign in again.')}})});

// The same small interface the artifact's database has. Each trip is one of the account's own trip rows.
const rows=new Map(),listeners=[];let round=0,writing=0,seen=null;
const fail=e=>{throw{code:'unavailable',message:e.message}};
async function poll(){
  if(!user||writing)return;const mine=round,ask=c=>sb.from('getaway_trips').select(c).eq('owner_id',user.id).not('cruise_details->planner','is',null);
  // Trips are only downloaded again when one of them has changed.
  const head=await ask('id,updated_at');if(head.error||mine!==round||writing)return;const now=head.data.map(r=>r.id+r.updated_at).sort().join();if(now===seen)return;
  const{data,error}=await ask('id,planner:cruise_details->planner');
  if(error||mine!==round||writing)return; // something was saved meanwhile, so this answer is old
  seen=now;rows.clear();const docs=data.map(r=>{rows.set(r.planner.id,r.id);return{id:r.planner.id,data:()=>r.planner}});
  listeners.forEach(f=>f({metadata:{fromCache:false},docs}))}
const write=fn=>async v=>{round++;writing++;try{const{error}=await fn(v);if(error)fail(error)}finally{writing--;round++}};
const db={
  doc(path){const id=path.split('/')[1];return{
    set:write(v=>{
      const cols={owner_id:user.id,title:(v.name.trim()||'Trip').slice(0,160),destination:v.place||'',start_date:v.start||null,end_date:v.end||null,cruise_details:{planner:v},updated_at:new Date().toISOString()};
      if(!rows.has(id))rows.set(id,crypto.randomUUID());
      return sb.from('getaway_trips').upsert({id:rows.get(id),...cols})}),
    delete:write(async()=>{if(!rows.has(id))return{};const r=await sb.from('getaway_trips').delete().eq('id',rows.get(id));if(!r.error)rows.delete(id);return r})}},
  collection(c){return{onSnapshot(f){
    if(c==='trips'){listeners.push(f);poll();setInterval(()=>document.hidden||poll(),20000);document.addEventListener('visibilitychange',()=>document.hidden||poll())}
    if(c==='people')setTimeout(()=>f({metadata:{fromCache:false},docs:[]}))}}}};
window.claude={use:async n=>{if(n!=='db')return null;await inside;return db}};
window.readPage=async url=>{
  await inside;const{data}=await sb.auth.getSession();
  const r=await fetch('/api/cruise-preview',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+(data.session?.access_token||'')},body:JSON.stringify({url})}),j=await r.json().catch(()=>({}));
  if(!r.ok||!j.plan)throw Error(j.error||'The page could not be read right now.');return j.plan};
}
