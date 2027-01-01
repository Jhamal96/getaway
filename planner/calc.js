// Who pays what. All money is in cents.
const isIn=(t,p)=>t.people[p]?.status==='in';
const inIds=t=>folk(t).filter(p=>isIn(t,p));
const pick=(t,p,id)=>t.people[p]?.picks?.[id];
// Gratuity (tips) and insurance (ins) are each traveler's choice. The organizer's amount wins over the page's.
// Insurance is per guest; one person alone in a room can have a price of their own.
const extra=(it,room,k,alone)=>it[k]??(k==='ins'&&alone?room?.solo?.ins:room?.[k])??null;
// Plus ones travel, and are paid for, with the person who brings them.
const guestsOf=(t,p)=>Array.isArray(t.people[p]?.guests)?t.people[p].guests:[];
const party=(t,p)=>1+guestsOf(t,p).length;
const heads=(t,ids)=>ids.reduce((a,p)=>a+party(t,p),0);
const MOST=7,mayBring=(t,p)=>p===t.owner?MOST:Math.min(MOST,t.people[p]?.plus??t.plus??0);
// Gratuity is a daily rate for the kind of room, for every night, for each guest aged two or older.
const RATES=[[/carnival/i,1700,1900]];
const isSuite=r=>r?.id==='su'||/\bsuite\b/i.test((r?.name||'')+' '+(r?.about||''))&&!/\b(interior|balcony|ocean view)\b/i.test(r?.about||'');
const tipRate=(it,suite)=>(suite?it.tipSuite:it.tipDay)??RATES.find(([re])=>re.test(it.provider||''))?.[suite?2:1]??null;
const tipsEach=(it,room)=>{const r=tipRate(it,isSuite(room));return r!=null&&daysBetween(it.start,it.end)>0?r*nights(it):extra(it,room,'tips')};
const tipped=(t,p)=>1+guestsOf(t,p).filter(g=>!g.baby).length;
// The first two guests in each room pay the full fare. A room holds four.
const fullFares=n=>Math.min(n,2*Math.ceil(n/4));
const cruiseFare=(it,room,n)=>room.price==null?null:room.price*fullFares(n)+(it.third??room.price)*(n-fullFares(n));
// Shared bookings include everyone unless they opt out. Activities are the other way round.
const joins=(t,p,it)=>it.kind==='activity'?pick(t,p,it.id)===true:pick(t,p,it.id)!==false;
const nights=it=>Math.max(1,daysBetween(it.start,it.end));
function daysBetween(a,b){if(!a||!b)return 0;const u=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};return Math.round((u(b)-u(a))/864e5)}
// Splits to the cent: the first people listed carry any leftover cents.
function splitCents(total,ids,me,size=()=>1){let n=0,at=0;for(const p of ids){if(p===me)at=n;n+=size(p)}const k=size(me),base=Math.floor(total/n),spare=total-base*n;return base*k+Math.max(0,Math.min(k,spare-at))}
function itemTotal(it){const p=it.price;if(!p||p.amount==null)return null;return p.basis==='per_night'?p.amount*nights(it):p.basis==='per_day'?p.amount*Math.max(1,daysBetween(it.start,it.end)):p.amount}
// The people sharing a booking, counting `me` even before they have said yes.
const sharers=(t,it,me)=>folk(t).filter(p=>(isIn(t,p)||p===me)&&joins(t,p,it));
function linesFor(t,me){
  const out=[],n=party(t,me);
  for(const it of t.items){
    if(!joins(t,me,it))continue;
    const est=!it.confirmed;
    if(it.kind==='cruise'){
      const c=pick(t,me,it.id)||{},room=it.rooms.find(r=>r.id===c.room);
      if(!room){out.push({id:it.id,kind:it.kind,name:it.name,detail:'No stateroom picked yet',amount:null,est});continue}
      const solo=c.mate==='solo'&&n===1;
      const mate=n>1?'for '+n+' guests':c.mate&&!solo?'sharing with '+who(c.mate).name:solo?'alone, so both fares':'roommate needed';
      // room.tax is the part of the page's fare that is taxes, so splitting it out never changes the total.
      const x=solo?2:n,own=solo&&!it.taxes&&room.price!=null?room.solo:null,fare=own?own.price:solo?(room.price==null?null:room.price*2):cruiseFare(it,room,n),tax=own?own.tax:!it.taxes&&fare&&room.tax<room.price?room.tax*x:0;
      // The cruise line lists its own required fees apart from the fare, so the bill does too.
      const req=own?own.fees||0:tax&&room.fees?room.fees*x:0,fees=req<fare-tax?req:0;
      out.push({id:it.id,kind:it.kind,name:it.name,detail:(tax?'Cruise fare, ':'')+room.name+', '+mate,amount:fare==null?null:fare-tax-fees,est});
      if(fees)out.push({id:it.id+'r',kind:it.kind,name:'Required cruise fees and expenses',detail:solo?'For both fares':n>1?'For '+n+' guests':'Per person',amount:fees,est});
      if(tax)out.push({id:it.id+'t',kind:it.kind,name:fees?'Government taxes and fees':'Taxes and port fees',detail:solo?'For both fares':n>1?'For '+n+' guests':'Per person',amount:tax,est});
      if(it.taxes)out.push({id:it.id+'t',kind:it.kind,name:'Taxes and port fees',detail:n>1?'For '+n+' guests':'Per person',amount:it.taxes*n,est});
      if(it.untaxed&&!it.taxes&&!tax&&fare)out.push({id:it.id+'t',kind:it.kind,name:'Taxes and port fees',detail:'Not in the fare',amount:null,est});
      if(c.tips){const a=tipsEach(it,room),k=tipped(t,me);out.push({id:it.id+'tips',kind:it.kind,name:'Gratuities',detail:tipsHow(it,room,k),amount:a==null?null:a*k,est})}
      if(c.ins){const a=extra(it,room,'ins',solo);out.push({id:it.id+'ins',kind:it.kind,name:'Travel insurance',detail:n>1?'For '+n+' guests':'Your choice',amount:a==null?null:a*n,est})}
      continue;
    }
    const tot=itemTotal(it),per=it.price?.basis==='per_person';
    if(tot==null){out.push({id:it.id,kind:it.kind,name:it.name,detail:'No price yet',amount:null,est});continue}
    if(per)out.push({id:it.id,kind:it.kind,name:it.name,detail:n>1?n+' at '+money(tot)+' each':it.kind==='flight'?it.sub||'Your ticket':it.kind==='activity'?'Your ticket':'Per person',amount:tot*n,est});
    else{const ids=sharers(t,it,me),h=heads(t,ids);out.push({id:it.id,kind:it.kind,name:it.name,detail:ids.length>1?money(tot)+' split '+h+' ways'+(n>1?', '+n+' of them yours':''):n>1?'Only your group so far':'Only you so far',amount:splitCents(tot,ids,me,p=>party(t,p)),est})}
  }
  if(t.fee)out.push({id:'fee',kind:'fee',name:'Trip fee',detail:n>1?n+' at '+money(t.fee)+' each':t.feeFor||'Shared costs',amount:t.fee*n,est:false});
  return out;
}
// A deposit is the first part of what a person already owes, never an extra amount.
// Cruise and per person bookings: an amount for each guest, or the deposit the cruise line asks for the room they picked. Shared bookings: split like the price.
const hasDep=it=>it.depRoom?it.rooms?.some(r=>r.dep>0):it.dep>0;
function depositOf(t,p,it){
  if(!hasDep(it)||!joins(t,p,it))return 0;
  const n=party(t,p),ids=sharers(t,it,p),own=new Set(['','r','t','tips','ins'].map(x=>it.id+x)),ls=linesFor(t,p).filter(l=>own.has(l.id));let a;
  if(it.depRoom){const c=pick(t,p,it.id)||{},d=it.rooms.find(r=>r.id===c.room)?.dep;if(!d)return 0;a=c.mate==='solo'&&n===1?d:Math.ceil(d/2)*n}
  else a=it.kind==='cruise'||it.price?.basis==='per_person'?it.dep*n:splitCents(it.dep,ids,p,q=>party(t,q));
  return gaps(ls)?a:Math.min(a,sum(ls))}
// What is still open on each deposit. Money received covers the earliest one first.
function depositsFor(t,p){
  let paid=t.people[p]?.paid||0;
  return t.items.map(it=>({id:it.id,name:it.name,due:it.depDue||'',amount:depositOf(t,p,it)})).filter(d=>d.amount>0).sort((a,b)=>(a.due||'9')<(b.due||'9')?-1:1)
    .map(d=>{const got=Math.max(0,Math.min(d.amount,paid));paid-=got;return{...d,left:d.amount-got}})}
const depositLeft=(t,p)=>depositsFor(t,p).reduce((a,d)=>a+d.left,0);
const sum=ls=>ls.reduce((a,l)=>a+(l.amount||0),0);
const tipsHow=(it,room,k)=>{const r=tipRate(it,isSuite(room));return r==null||daysBetween(it.start,it.end)<1?(k>1?'For '+k+' guests':'Your choice'):money(r)+' a day for '+nights(it)+(nights(it)===1?' day':' days')+(k>1?', '+k+' guests':'')};
// A trip fee equal to a cruise fare is almost always that fare typed in a second time.
const feeTwice=t=>{if(t.fee)for(const c of t.items)if(c.kind==='cruise')for(const r of c.rooms)if(r.price===t.fee||r.price*2===t.fee)return r;return null};
const totalFor=(t,p)=>sum(linesFor(t,p));
const groupTotal=t=>inIds(t).reduce((a,p)=>a+totalFor(t,p),0);
const gaps=ls=>ls.filter(l=>l.amount==null).length;
function money(c){if(c==null||!Number.isFinite(+c))return'';c=+c;const w=c%100===0;return(c<0?'-':'')+'$'+(Math.abs(c)/100).toLocaleString('en-US',{minimumFractionDigits:w?0:2,maximumFractionDigits:w?0:2})}
if(typeof module!=='undefined')module.exports={linesFor,sum,totalFor,groupTotal,splitCents,itemTotal,daysBetween};
