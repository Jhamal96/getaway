// Saves each trip and each person as its own document in the page's database, with a copy in this browser.
// Edits made here win until they are saved; everything else follows the database.
function makeStore({key,getDocs,setDoc,onChange,onStatus}){
  const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):x);
  let db=null,last={},tries=0;const dirty=new Set(),busy=new Set(),ready=new Set(),COLS=['trips','people'];
  const st={state:'waiting'},say=s=>{if(st.state!==s){st.state=s;onStatus(s)}};
  try{(JSON.parse(localStorage.getItem(key+'-unsaved'))||[]).forEach(k=>dirty.add(k))}catch{}
  const keepList=()=>{try{localStorage.setItem(key+'-unsaved',JSON.stringify([...dirty]))}catch{}};
  const snap=()=>{const o={},d=getDocs();for(const k in d)o[k]=canon(d[k]);return o};
  last=snap();
  const col=k=>k.split('/')[0];
  async function push(k){
    if(busy.has(k)||!db||!ready.has(col(k)))return;busy.add(k);say('saving');const c=last[k],v=getDocs()[k];
    try{await(v?db.doc(k).set(clone(v)):db.doc(k).delete());tries=0;if(last[k]===c){dirty.delete(k);keepList()}busy.delete(k);if(dirty.has(k))push(k);else if(!dirty.size)say('saved')}
    catch(e){busy.delete(k);say('failed');if(e?.code!=='invalid_argument'&&e?.code!=='quota_exceeded'&&tries++<4)setTimeout(()=>dirty.has(k)&&push(k),2000*tries+Math.random()*800)}}
  const flush=()=>{for(const k of dirty)push(k)};
  function changed(){const now=snap();for(const k of new Set([...Object.keys(now),...Object.keys(last)]))if(now[k]!==last[k])dirty.add(k);last=now;keepList();if(db)flush()}
  function take(c,s){
    if(s.metadata?.fromCache)return;
    let moved=false;const seen=new Set();
    for(const d of s.docs){const k=c+'/'+d.id;seen.add(k);if(dirty.has(k)||busy.has(k))continue;const v=d.data();if(canon(v)!==last[k]&&setDoc(k,clone(v)))moved=true}
    for(const k in last)if(col(k)===c&&!seen.has(k)&&!dirty.has(k)&&!busy.has(k)&&setDoc(k,null))moved=true;
    last=snap();ready.add(c);
    if(ready.size===COLS.length){clearTimeout(slow);if(!dirty.size)say('saved')}
    onChange(moved);flush()}
  const slow=setTimeout(()=>{if(ready.size<COLS.length)say(db?'slow':'local')},10000);
  (async()=>{
    try{db=await window.claude?.use?.('db')||null}catch{}
    if(!db){clearTimeout(slow);say('local');return}
    for(const c of COLS)db.collection(c).onSnapshot(s=>take(c,s),()=>{ready.delete(c);clearTimeout(slow);say('failed')})})();
  return{changed,st,retry:flush}}
