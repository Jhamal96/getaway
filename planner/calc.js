// Who pays what. All money is in cents.
const isIn=(t,p)=>t.people[p]?.status==='in';
const inIds=t=>folk(t).filter(p=>isIn(t,p));
const pick=(t,p,id)=>t.people[p]?.picks?.[id];
// Shared bookings include everyone unless they opt out. Activities are the other way round.
const joins=(t,p,it)=>it.kind==='activity'?pick(t,p,it.id)===true:pick(t,p,it.id)!==false;
const nights=it=>Math.max(1,daysBetween(it.start,it.end));
function daysBetween(a,b){if(!a||!b)return 0;const u=s=>{const[y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)};return Math.round((u(b)-u(a))/864e5)}
// Splits to the cent: the first people listed carry any leftover cents.
function splitCents(total,ids,me){const n=ids.length,base=Math.floor(total/n),i=ids.indexOf(me);return base+(i<total-base*n?1:0)}
function itemTotal(it){const p=it.price;if(!p||p.amount==null)return null;return p.basis==='per_night'?p.amount*nights(it):p.basis==='per_day'?p.amount*Math.max(1,daysBetween(it.start,it.end)):p.amount}
// The people sharing a booking, counting `me` even before they have said yes.
const sharers=(t,it,me)=>folk(t).filter(p=>(isIn(t,p)||p===me)&&joins(t,p,it));
function linesFor(t,me){
  const out=[];
  for(const it of t.items){
    if(!joins(t,me,it))continue;
    const est=!it.confirmed;
    if(it.kind==='cruise'){
      const c=pick(t,me,it.id)||{},room=it.rooms.find(r=>r.id===c.room);
      if(!room){out.push({id:it.id,kind:it.kind,name:it.name,detail:'No stateroom picked yet',amount:null,est});continue}
      const solo=c.mate==='solo';
      const mate=c.mate&&!solo?'sharing with '+who(c.mate).name:solo?'alone, so both fares':'roommate needed';
      out.push({id:it.id,kind:it.kind,name:it.name,detail:room.name+', '+mate,amount:room.price==null?null:room.price*(solo?2:1),est});
      if(it.taxes)out.push({id:it.id+'t',kind:it.kind,name:'Taxes and port fees',detail:'Per person',amount:it.taxes,est});
      continue;
    }
    const tot=itemTotal(it),per=it.price?.basis==='per_person';
    if(tot==null){out.push({id:it.id,kind:it.kind,name:it.name,detail:'No price yet',amount:null,est});continue}
    if(per)out.push({id:it.id,kind:it.kind,name:it.name,detail:it.kind==='flight'?it.sub||'Your ticket':it.kind==='activity'?'Your ticket':'Per person',amount:tot,est});
    else{const ids=sharers(t,it,me);out.push({id:it.id,kind:it.kind,name:it.name,detail:ids.length>1?money(tot)+' split '+ids.length+' ways':'Only you so far',amount:splitCents(tot,ids,me),est})}
  }
  if(t.fee)out.push({id:'fee',kind:'fee',name:'Trip fee',detail:t.feeFor||'Shared costs',amount:t.fee,est:false});
  return out;
}
const sum=ls=>ls.reduce((a,l)=>a+(l.amount||0),0);
const totalFor=(t,p)=>sum(linesFor(t,p));
const groupTotal=t=>inIds(t).reduce((a,p)=>a+totalFor(t,p),0);
const gaps=ls=>ls.filter(l=>l.amount==null).length;
function money(c){if(c==null||!Number.isFinite(+c))return'';c=+c;const w=c%100===0;return(c<0?'-':'')+'$'+(Math.abs(c)/100).toLocaleString('en-US',{minimumFractionDigits:w?0:2,maximumFractionDigits:w?0:2})}
if(typeof module!=='undefined')module.exports={linesFor,sum,totalFor,groupTotal,splitCents,itemTotal,daysBetween};
