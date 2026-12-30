// Relief map in Web Mercator. The image covers these edges in degrees.
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const MAP={L:-100,R:-55,T:38.5,B:17,W:3000,H:1635};
const merc=l=>Math.asinh(Math.tan(l*Math.PI/180));
const project=([lon,lat])=>[(lon-MAP.L)/(MAP.R-MAP.L)*MAP.W,(merc(MAP.T)-merc(lat))/(merc(MAP.T)-merc(MAP.B))*MAP.H];
const mapHTML=(t,sel)=>`<div class="map" data-map data-sel="${esc(sel||'')}"><svg role="img" aria-label="Route: ${esc(placesOf(t).join(', ')||'no places yet')}"><image href="img/map.jpg" width="${MAP.W}" height="${MAP.H}"/><g></g></svg></div>`;
const viewOf=new WeakMap();
function drawMap(el,t,animate){
  const w=el.clientWidth,h=el.clientHeight,foot=el.closest('.route')?64:0;if(!w||!h)return; // the route tile has a bar along its bottom edge
  const stops=known(t),names=[...new Set(stops)],pts=names.map(n=>project(PLACES[n]));
  const sel=el.dataset.sel,svg=el.firstElementChild,g=svg.lastElementChild;
  let xs=pts.length?pts.map(p=>p[0]):[MAP.W*.25,MAP.W*.8],ys=pts.length?pts.map(p=>p[1]):[MAP.H*.2,MAP.H*.8],cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2;
  let vw=Math.max(Math.max(...xs)-Math.min(...xs),90)*(w<420?1.65:1.42),vh=Math.max(Math.max(...ys)-Math.min(...ys),90)*1.5;
  if(sel&&PLACES[sel]){[cx,cy]=project(PLACES[sel]);vw*=.62;vh*=.62}
  if(vw/vh<w/(h-foot))vw=vh*w/(h-foot);vh=vw*h/w;cy+=foot/2*vw/w;
  const f=Math.min(1,MAP.W/vw,MAP.H/vh);vw*=f;vh*=f;
  const x=Math.min(Math.max(cx-vw/2,0),MAP.W-vw),y=Math.min(Math.max(cy-vh/2,0),MAP.H-vh),to=[x,y,vw,vh];
  const paint=v=>{
    const k=v[2]/w;svg.setAttribute('viewBox',v.join(' '));
    let path='';
    for(let i=1;i<stops.length;i++){const a=project(PLACES[stops[i-1]]),b=project(PLACES[stops[i]]),mx=(a[0]+b[0])/2+(b[1]-a[1])*.14,my=(a[1]+b[1])/2-(b[0]-a[0])*.14;path+=`M${a}Q${mx} ${my} ${b}`}
    const boxes=[];
    g.innerHTML=`<path d="${path}" fill="none" stroke="#fff" stroke-width="${2*k}" stroke-linecap="round" stroke-dasharray="${1*k} ${6*k}"/>`+names.map((n,i)=>{
      const[px,py]=pts[i],on=n===sel,lw=(n.length*7.4+20)*k,lh=26*k;
      const spots=[[px+14*k,py-lh/2],[px-14*k-lw,py-lh/2],[px-lw/2,py+14*k],[px-lw/2,py-14*k-lh]];
      const ok=([a,b])=>a>v[0]+4*k&&a+lw<v[0]+v[2]-4*k&&b>v[1]+4*k&&b+lh<v[1]+v[3]-4*k&&!boxes.some(q=>a<q[0]+lw*1.02&&a+q[2]>q[0]&&b<q[1]+lh&&b+lh>q[1])&&!pts.some((p,j)=>j!==i&&p[0]>a-9*k&&p[0]<a+lw+9*k&&p[1]>b-9*k&&p[1]<b+lh+9*k);
      const s=spots.find(ok);if(s)boxes.push([s[0],s[1],lw]);
      return`<g class="stop" data-a="stop" data-v="${esc(n)}"><circle cx="${px}" cy="${py}" r="${22*k}" fill="transparent"/><circle cx="${px}" cy="${py}" r="${(on?13:10)*k}" fill="#fff" fill-opacity=".32"/><circle cx="${px}" cy="${py}" r="${(on?7:5)*k}" fill="${on?'#ffdc6b':'#fff'}"/>${s?`<rect x="${s[0]}" y="${s[1]}" width="${lw}" height="${lh}" rx="${lh/2}" fill="#0b2a2e" fill-opacity=".72"/><text x="${s[0]+lw/2}" y="${s[1]+lh*.68}" font-size="${13*k}" text-anchor="middle" fill="#fff">${esc(n)}</text>`:''}</g>`}).join('');
  };
  const from=viewOf.get(el);viewOf.set(el,to);
  if(!animate||!from||matchMedia('(prefers-reduced-motion:reduce)').matches)return paint(to);
  const t0=performance.now(),run=n=>{const p=Math.min(1,(n-t0)/420),q=1-Math.pow(1-p,4);paint(from.map((a,i)=>a+(to[i]-a)*q));if(p<1&&el.isConnected)requestAnimationFrame(run)};requestAnimationFrame(run);
}
