/* ================= LUCI E VISIONE (codice comune) =================
   Calcolo puro su una mappa qualunque: lo usano le Mappe (editor e vista giocatori) e il tavolo,
   che così toglie i token al buio prima di mandare la mappa ai telefoni.
   m.light: assente = luce intensa (nulla cambia), "dim" = penombra, "dark" = buio.
   Sorgenti: o.light = {b,d} in ft (luce intensa e penombra oltre); senza o.light, Torcia, Fuoco e Candele fanno luce da sé.
   La luce si ferma a muri, vuoti e porte non aperte (che restano illuminati sul bordo).
   Scurovisione (dvOf(o) in ft): entro il raggio la penombra vale come luce e il buio si vede in grigio.
   Livello per casella: 0 buio, 1 penombra, 2 luce, 3 scurovisione (buio visto in grigio). */
const LUCI_CH="0123456789abcdefghijklmnopqrstuvwxyz";
const LUCI_DEF={torch:{b:20,d:20},campfire:{b:20,d:20},candles:{b:5,d:5}};
const luciAttive=m=>!!m&&(m.light==="dim"||m.light==="dark");
function luceDi(o){if(o.light&&typeof o.light==="object")return(+o.light.b||0)+(+o.light.d||0)>0?{b:+o.light.b||0,d:+o.light.d||0}:null;return o.type==="prop"?LUCI_DEF[o.icon]||null:null}
const luciPorta=o=>o.door==="open"||o.door==="closed"||o.door==="locked"?o.door:(o.icon==="locked-door"?"locked":"closed");
/* caselle che fermano luce e vista: muri, vuoti, porte non aperte (una porta decide da sola anche se sta su un muro) */
function luciOstacoli(m){const w=m.grid.w,h=m.grid.h,doors=new Map();
  (m.objects||[]).forEach(o=>{if(o.type!=="door")return;const s=o.size||1;for(let j=0;j<s;j++)for(let i=0;i<s;i++)doors.set((o.x+i)+","+(o.y+j),luciPorta(o))});
  return(x,y)=>{if(x<0||y<0||x>=w||y>=h)return true;const d=doors.get(x+","+y);if(d)return d!=="open";
    const p=(m.palette||[])[LUCI_CH.indexOf((m.terrain[y]||"")[x])];return!p||p.k==="wall"||!!p.wall||(p.pattern==="none"&&!p.tex)}}
/* caselle raggiunte da un elemento entro rc caselle dal suo centro, in ampiezza; fn(x,y,distanza) */
function luciRaggio(m,stop,o,rc,fn){const s=o.size||1,cx=o.x+s/2,cy=o.y+s/2,W=m.grid.w,H=m.grid.h;
  const dist=(x,y)=>Math.hypot(x+.5-cx,y+.5-cy),seen=new Set(),st=[];
  for(let j=0;j<s;j++)for(let i=0;i<s;i++){const x=o.x+i,y=o.y+j;
    /* una torcia appesa al muro illumina dalla casella accanto */
    if(stop(x,y)){if(x>=0&&y>=0&&x<W&&y<H){fn(x,y,0);seen.add(x+","+y)}[[1,0],[-1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{if(!stop(x+dx,y+dy))st.push([x+dx,y+dy])})}else st.push([x,y])}
  for(let qi=0;qi<st.length;qi++){const [x,y]=st[qi],k=x+","+y;if(x<0||y<0||x>=W||y>=H)continue;const d=dist(x,y);if(d>rc+.5||seen.has(k))continue;seen.add(k);fn(x,y,d);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy,nk=nx+","+ny;if(seen.has(nk))continue;
      if(stop(nx,ny)){if(nx>=0&&ny>=0&&nx<W&&ny<H&&dist(nx,ny)<=rc+.5){seen.add(nk);fn(nx,ny,dist(nx,ny))}}else if(!dx||!dy)st.push([nx,ny])}}}
/* griglia dei livelli (null se la mappa è in luce intensa) */
function luciGriglia(m,dvOf){if(!luciAttive(m))return null;const w=m.grid.w,h=m.grid.h,cell=m.grid.cell||5,g=new Uint8Array(w*h).fill(m.light==="dim"?1:0),stop=luciOstacoli(m);
  (m.objects||[]).forEach(o=>{const L=luceDi(o);if(!L)return;const b=L.b/cell;luciRaggio(m,stop,o,(L.b+L.d)/cell,(x,y,d)=>{const v=d<=b+.5?2:1,i=y*w+x;if(g[i]<v)g[i]=v})});
  (m.objects||[]).forEach(o=>{const dv=dvOf?+dvOf(o)||0:0;if(!dv)return;luciRaggio(m,stop,o,dv/cell,(x,y)=>{const i=y*w+x;if(g[i]===1)g[i]=2;else if(g[i]===0)g[i]=3})});
  return g}
/* un elemento è visibile ai giocatori se è un PG (o ha scurovisione) oppure se almeno una sua casella non è al buio */
function luciVisibile(m,g,o,isPc){if(!g)return true;if(isPc)return true;const s=o.size||1;
  for(let j=0;j<s;j++)for(let i=0;i<s;i++){const x=o.x+i,y=o.y+j;if(x>=0&&y>=0&&x<m.grid.w&&y<m.grid.h&&g[y*m.grid.w+x]>0)return true}return false}
