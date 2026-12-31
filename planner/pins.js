// Traveler PINs for the preview in the artifact. On the Getaway sites, site.js asks the server instead and this file does nothing. A PIN is never stored: only a salted, slow hash of it is, one document per person.
// The live page needs the same calls answered by its server, because a page cannot be trusted to check a PIN itself.
if(!window.pins){
const LK='getaway-v5-pins',SK='getaway-pin-tries',hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
let D={},db=null,watch=()=>{};
const local=()=>{try{D=JSON.parse(localStorage.getItem(LK))||{}}catch{}};
const scramble=async(pin,salt)=>{const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:120000},k,256))};
const good=d=>d&&typeof d.salt==='string'&&typeof d.hash==='string';
const tries=()=>{try{return JSON.parse(sessionStorage.getItem(SK))||[]}catch{return[]}},note=a=>{try{sessionStorage.setItem(SK,JSON.stringify(a))}catch{}};
const ready=(async()=>{
  try{db=await window.claude?.use?.('db')||null}catch{}
  if(!db)return local();
  await new Promise(go=>{setTimeout(go,8000);db.collection('pins').onSnapshot(s=>{const o={};s.docs.forEach(d=>{if(good(d.data()))o[d.id]=d.data()});D=o;watch();if(!s.metadata?.fromCache)go()},go)})})();
const put=async(p,v)=>{if(db)await(v?db.doc('pins/'+p).set(v):db.doc('pins/'+p).delete());if(v)D[p]=v;else delete D[p];if(!db)try{localStorage.setItem(LK,JSON.stringify(D))}catch{}watch()};
const find=async pin=>{for(const[p,d]of Object.entries(D))if(await scramble(pin,d.salt)===d.hash)return p;return null};
window.pins={
  ready,onChange(f){watch=f},
  has:p=>!!D[p],when:p=>D[p]?.at||'',used:()=>'',
  // Six wrong PINs close the door for a minute.
  async open(pin){await ready;const old=tries().filter(t=>Date.now()-t<60000);if(old.length>=6)return{error:'Too many tries. Wait a minute, then try again.'};
    const p=await find(pin);if(p){note([]);return{person:p}}note([...old,Date.now()]);return{error:'That PIN is not right. Check it and try again.'}},
  async set(p,pin){await ready;const o=await find(pin);if(o&&o!==p)return{error:'Someone else already has that PIN. Pick a different one.'};
    const salt=hex(crypto.getRandomValues(new Uint8Array(16)));await put(p,{salt,hash:await scramble(pin,salt),at:new Date().toISOString()});return{}},
  clear:p=>put(p,null)};
}
