/* ================= APP PER WINDOWS: IL TAVOLO SUI TELEFONI (uguale in tutti i tool) =================
   Solo nell'app. I giocatori seguono la partita dal proprio telefono, in sola lettura: l'app fa da server sulla rete di casa
   (src-tauri/src/tavolo.rs) e il telefono apre tavolo/index.html. Ogni PG ha il suo QR, con un codice che resta valido tra
   una sessione e l'altra finché il master non lo rigenera; c'è anche un QR «spettatore» (mappa e iniziativa, senza scheda).
   - Cosa riceve un telefono lo decide questa pagina, prima dell'invio: la mappa senza note, elementi nascosti e tutto ciò che
     sta sotto la nebbia (anche nell'immagine di sfondo, coperta di nero); il tracker senza combattenti nascosti né PF dei mostri;
     la scheda completa solo del proprio PG. Al telefono non arriva nulla di riservato.
   - Di default tutti vedono la mappa della TV (l'ultima aperta nelle Mappe); con «Mappe separate» ogni PG può averne una sua.
   - Una sola finestra dell'app fa il lavoro (Web Locks): legge i dati dallo storage e ascolta la vista giocatori delle Mappe
     sul canale "dnd5e-maps" (spostamenti, nebbia, indicazioni, schermo nero, handout, anche quelli per un solo giocatore). */
const TAV_SP="spett",TAV_OBJ_VIS={token:"all",poi:"dm",prop:"all",trap:"dm",treasure:"dm",door:"all",note:"dm"};
const TAV={on:false,lead:false,info:null,keysS:"",live:{},last:{},rm:{},objs:{},bgm:{},imgR:{},imgs:new Set(),scr:null,scrp:{},t:null,poll:null,busy:false,again:false};
let TAV_BC=null,TAV_BC2=null;
function tavCfg(){const o=dbGet("tavolo",null)||{};
  return{tok:o.tok&&typeof o.tok==="object"?o.tok:{},sep:!!o.sep,map:o.map&&typeof o.map==="object"?o.map:{},tv:typeof o.tv==="string"?o.tv:""}}
function tavNewTok(){const a=new Uint8Array(18);crypto.getRandomValues(a);return btoa(String.fromCharCode.apply(null,a)).replace(/\+/g,"-").replace(/\//g,"_")}
const tavPcs=()=>{const a=dbGet("chars",[]);return(Array.isArray(a)?a:[]).filter(c=>c&&/^[\w-]+$/.test(c.id||""))};
const tavPcName=c=>(c.st&&c.st.name)||c.name||"PG";
const tavRoles=()=>tavPcs().map(c=>c.id).concat(TAV_SP);
/* codici di tutti i ruoli, creati la prima volta che servono: {codice: ruolo} */
function tavKeys(){const c=tavCfg();let ch=false;
  tavRoles().forEach(r=>{if(typeof c.tok[r]!=="string"||c.tok[r].length<20){c.tok[r]=tavNewTok();ch=true}});if(ch)dbSet("tavolo",c);
  const k={};tavRoles().forEach(r=>{k[c.tok[r]]=r});return k}
/* ---- cosa vede ciascuno ---- */
function tavMaps(){const a=dbGet("maps",[]);return(Array.isArray(a)?a:[]).filter(m=>m&&m.id&&m.grid)}
const tavMapGet=id=>TAV.live[id]||tavMaps().find(m=>m.id===id)||null;
function tavTv(c){const all=tavMaps();if(c.tv&&(TAV.live[c.tv]||all.some(m=>m.id===c.tv)))return c.tv;
  const s=all.slice().sort((a,b)=>String(b.updated||"").localeCompare(String(a.updated||"")))[0];return s?s.id:""}
const tavRoleMap=(c,r)=>r!==TAV_SP&&c.sep&&c.map[r]&&tavMapGet(c.map[r])?c.map[r]:tavTv(c);
function tavNames(){const a=n=>{const v=dbGet(n,[]);return Array.isArray(v)?v:[]},pc={},npc={},hb={},dv={};
  a("chars").forEach(c=>{if(c&&c.id){pc[c.id]=tavPcName(c);if(c.st&&+c.st.dv>0)dv[c.id]=+c.st.dv}});a("npcs").forEach(n=>{if(n&&n.id)npc[n.id]=n.name||""});a("encHb").forEach(m=>{if(m&&m.id)hb[m.id]=m.it||m.n||""});return{pc,npc,hb,dv}}
const tavShownFn=m=>{const f=m.fog&&m.fog.on?m.fog.shown||[]:null;return(x,y)=>!f||(f[y]||"")[x]==="1"};
/* un elemento è per i giocatori se non è nascosto né una nota, non sta tutto sotto la nebbia e non è al buio
   (i PG e chi ha scurovisione si vedono anche al buio): vale per la mappa e per i gesti dal vivo */
const tavDv=(o,N)=>o.type!=="token"?0:o.ref&&o.ref.t==="pc"?(N.dv&&N.dv[o.ref.id])||0:+o.dv||0;
function tavSeesFn(m,N){const shown=tavShownFn(m),lg=luciGriglia(m,o=>tavDv(o,N));
  const vis=o=>o.vis==="dm"||o.vis==="all"?o.vis:o.secret?"dm":(TAV_OBJ_VIS[o.type]||"dm");
  const seen=o=>{const s=Math.max(1,Math.min(4,o.size|0||1));for(let j=0;j<s;j++)for(let i=0;i<s;i++)if(shown(o.x+i,o.y+j))return true;return false};
  const lit=o=>luciVisibile(m,lg,o,o.type==="token"&&((o.ref&&o.ref.t==="pc")||tavDv(o,N)>0));
  return o=>o.type!=="note"&&vis(o)==="all"&&seen(o)&&lit(o)}
/* i terreni che nessuna casella scoperta usa restano al loro posto (gli indici contano) ma senza nome né immagine */
function tavPalette(pal,terrain){const used=new Set(terrain.join(""));
  return(Array.isArray(pal)?pal:[]).map((p,i)=>!p||used.has(LUCI_CH[i])||!(p.n||p.tex)?p:{k:"x"+i,pattern:"stone",color:"#000000"})}
/* la mappa per i giocatori: niente note, niente elementi nascosti o sotto la nebbia, terreno coperto azzerato; nomi già decisi */
function tavMapFor(m,N){const w=m.grid.w,h=m.grid.h,shown=tavShownFn(m),pl=Object.assign({pcHp:true,names:"all"},m.players||{}),sees=tavSeesFn(m,N);
  const name=o=>{if(o.alias)return o.alias;const r=o.ref||{};return(r.t==="pc"?N.pc[r.id]:r.t==="npc"?N.npc[r.id]:r.t==="hb"?N.hb[r.id]:"")||o.label||""};
  const lbl=o=>{const n=name(o);if(!n)return"";if(o.type!=="token")return n;if(pl.names==="none")return"";if(pl.names==="pc")return o.ref&&o.ref.t==="pc"?n:"";return n};
  const objects=(Array.isArray(m.objects)?m.objects:[]).filter(o=>o&&sees(o)).map(o=>{const l=lbl(o),r={id:o.id,type:o.type,x:o.x,y:o.y,size:o.size,icon:o.icon,label:l};
    if(l)r.alias=l;if(o.img)r.img=o.img;if(o.trk)r.trk=o.trk;if(o.own)r.own=o.own;if(o.ref&&o.ref.t==="pc"&&o.ref.id)r.ref={t:"pc",id:o.ref.id};
    /* stato della porta (come doorState delle Mappe): la «porta chiusa a chiave» della tavolozza parte chiusa a chiave */
    /* luci e scurovisione: il telefono calcola da sé cosa è illuminato */
    if(o.light&&typeof o.light==="object")r.light={b:+o.light.b||0,d:+o.light.d||0};if(r.ref&&N.dv&&N.dv[r.ref.id])r.dv=N.dv[r.ref.id];
    if(o.type==="door")r.door=o.door==="open"||o.door==="closed"||o.door==="locked"?o.door:(o.icon==="locked-door"?"locked":"closed");r.vis="all";return r});
  const terrain=(m.terrain||[]).slice(0,h).map((row,y)=>{let s="";for(let x=0;x<w;x++)s+=shown(x,y)?(row[x]||"0"):"0";return s});
  const areas=(Array.isArray(m.areas)?m.areas:[]).filter(a=>a&&a.vis!=="dm"&&shown(Math.floor(a.x),Math.floor(a.y))).map(a=>{const c=Object.assign({},a);delete c.fx;return c});
  return{id:m.id,v:m.v,name:m.name,grid:m.grid,palette:tavPalette(m.palette,terrain),terrain,objects,areas,fog:{on:!!(m.fog&&m.fog.on),shown:(m.fog&&m.fog.shown)||[]},notes:"",light:m.light,atmo:m.atmo,
    created:m.created,updated:m.updated,players:Object.assign({},pl,{init:false})}}
/* tracker: solo le righe visibili; dei mostri solo se sono a terra; i PF dei PG se la mappa li mostra (il proprio sempre) */
function tavTrk(r,pl){const t=dbGet("encTrk",null);if(!t||!Array.isArray(t.list))return{list:[],turn:-1,round:0,fx:[],on:false};
  const rows=t.list.filter(u=>u&&u.id&&visOf("trk",u)==="all"),act=t.list[t.turn];
  /* nomi delle creature come sulla mappa: con «solo PG» o «nessuno» i telefoni vedono «Creatura» */
  const list=rows.map(u=>{const o={id:u.id,name:u.pc||(pl.names||"all")==="all"?String(u.name||""):"Creatura",pc:!!u.pc,init:u.init??null,cond:Array.isArray(u.cond)?u.cond.map(String):[]};
    if(u.pc){o.charId=u.charId;if(pl.pcHp!==false||u.charId===r){o.hp=u.hp;o.hpMax=u.hpMax;o.thp=u.thp||0}}
    else o.hp=u.hp==null?null:u.hp<=0?0:1;return o});
  return{list,turn:act?rows.indexOf(act):-1,round:+t.round||0,fx:[],on:t.turn>=0}}
function tavChars(r,pl){return tavPcs().map(c=>{if(c.id===r)return{id:c.id,name:c.name,info:c.info,ts:c.ts,syncTs:c.syncTs,data:c.data,st:c.st};
  const s=c.st||{},st={name:tavPcName(c)};if(pl.pcHp!==false){st.hpM=s.hpM;st.hpC=s.hpC}return{id:c.id,name:c.name,st}})}
/* ---- immagini: lo sfondo coperto dove c'è nebbia (nuova immagine a ogni cambio, dopo una breve attesa) ---- */
function tavBg(m){const b=m.bg;if(!b||!b.img)return null;if(!(m.fog&&m.fog.on))return b.img;
  const key=[b.img,b.x,b.y,b.wc,(m.fog.shown||[]).join("")].join("|"),S=TAV.bgm[m.id]||(TAV.bgm[m.id]={n:0});
  if(S.key!==key&&S.pend!==key){S.pend=key;clearTimeout(S.t);S.t=setTimeout(()=>tavBgMake(m.id),S.id?400:0)}
  return S.key&&S.img===b.img?S.id:null}
async function tavMask(m){const b=m.bg,a=await assetGet(b.img).catch(()=>null);if(!a||!a.blob)return null;
  const bmp=await createImageBitmap(a.blob),cv=document.createElement("canvas");cv.width=bmp.width;cv.height=bmp.height;
  const x=cv.getContext("2d");x.drawImage(bmp,0,0);x.fillStyle="#000";const s=bmp.width/b.wc,f=m.fog.shown||[],W=cv.width,H=cv.height;
  const gx0=-b.x*s,gy0=-b.y*s,gx1=(m.grid.w-b.x)*s,gy1=(m.grid.h-b.y)*s;
  /* fuori dalla griglia non si vede nulla; dentro, nero sulle caselle coperte (con un pixel in più per non lasciare righe) */
  x.fillRect(0,0,W,Math.max(0,gy0));x.fillRect(0,gy1,W,H);x.fillRect(0,0,Math.max(0,gx0),H);x.fillRect(gx1,0,W,H);
  for(let y=0;y<m.grid.h;y++){const row=f[y]||"";for(let c=0;c<m.grid.w;c++)if(row[c]!=="1"){const px=gx0+c*s,py=gy0+y*s;
    if(px+s<0||py+s<0||px>W||py>H)continue;x.fillRect(Math.floor(px)-1,Math.floor(py)-1,Math.ceil(s)+2,Math.ceil(s)+2)}}
  return new Promise(res=>cv.toBlob(res,"image/jpeg",.85))}
async function tavBgMake(mid){const S=TAV.bgm[mid],m=tavMapGet(mid);if(!S||!m||!m.bg||!m.fog||!m.fog.on||!TAV.on){if(S)S.pend=null;return}
  const key=[m.bg.img,m.bg.x,m.bg.y,m.bg.wc,(m.fog.shown||[]).join("")].join("|");
  try{const blob=await tavMask(m);if(!blob)throw new Error("immagine di sfondo non trovata");
    const u=await blobToDataUrl(blob),id="lanbg_"+mid+"_"+(++S.n),old=S.id,roles=tavRoles().filter(r=>TAV.rm[r]===mid);
    await appInvoke("tavolo_img",{id,mime:"image/jpeg",b64:u.slice(u.indexOf(",")+1),ruoli:roles});TAV.imgs.add(id);TAV.imgR[id]=new Set(roles);
    if(old){appInvoke("tavolo_img_elimina",{ids:[old]}).catch(()=>{});TAV.imgs.delete(old);delete TAV.imgR[old]}
    Object.assign(S,{key,id,img:m.bg.img})}
  catch(e){console.warn("Tavolo, sfondo:",e);S.key=key}
  if(S.pend===key)S.pend=null;tavSoon()}
/* mette a disposizione le immagini per i ruoli che le vedono (un ruolo che ha visto un'immagine continua a poterla scaricare) */
async function tavGrant(g){for(const id in g){const want=g[id],have=TAV.imgR[id];if(have&&[...want].every(r=>have.has(r)))continue;
  const roles=[...new Set([...(have||[]),...want])];
  if(TAV.imgs.has(id))await appInvoke("tavolo_img",{id,mime:"",b64:"",ruoli:roles});
  else{if(id.indexOf("lanbg_")===0)continue;const a=await assetGet(id).catch(()=>null);if(!a||!a.blob)continue;const u=await blobToDataUrl(a.blob);
    await appInvoke("tavolo_img",{id,mime:a.mime||a.blob.type,b64:u.slice(u.indexOf(",")+1),ruoli:roles});TAV.imgs.add(id)}
  TAV.imgR[id]=new Set(roles)}}
/* ---- invio: per ogni ruolo e tipo parte solo ciò che è cambiato; ruoli con lo stesso contenuto in un'unica chiamata ---- */
function tavSoon(ms){clearTimeout(TAV.t);TAV.t=setTimeout(tavPublish,ms==null?150:ms)}
async function tavPublish(){if(!TAV.lead||!TAV.on)return;if(TAV.busy){TAV.again=true;return}TAV.busy=true;
  try{const keys=tavKeys(),ks=JSON.stringify(keys);if(ks!==TAV.keysS){TAV.info=await appInvoke("tavolo_avvia",{chiavi:keys});TAV.keysS=ks;
    /* a chi cambia codice il server toglie i messaggi tenuti da parte: si rimanda tutto */TAV.last={}}
    const c=tavCfg(),N=TAV.N=tavNames(),roles=tavRoles(),pcs=tavPcs(),camp=(typeof campCur==="function"&&campCur()||{}).name||"",byMap={},out=[],grant={};
    const give=(id,rs)=>{if(!id)return;const s=grant[id]||(grant[id]=new Set());rs.forEach(r=>s.add(r))};
    TAV.rm={};roles.forEach(r=>{const id=tavRoleMap(c,r);TAV.rm[r]=id;(byMap[id]=byMap[id]||[]).push(r)});
    for(const id in byMap){const rs=byMap[id],m=id?tavMapGet(id):null;let fm=null,pl={pcHp:true};
      if(m){fm=tavMapFor(m,N);pl=fm.players;const bg=tavBg(m);if(bg){fm.bg=Object.assign({},m.bg,{img:bg});give(bg,rs)}
        (fm.palette||[]).forEach(p=>give(p.tex,rs));fm.objects.forEach(o=>give(o.img,rs));TAV.objs[id]=new Set(fm.objects.map(o=>o.id))}
      rs.forEach(r=>{const pc=pcs.find(x=>x.id===r);
        out.push([r,"meta",{t:"meta",ruolo:r,pg:pc?{id:pc.id,name:tavPcName(pc)}:null,camp,mappa:m?m.name:"",sep:c.sep}]);
        out.push([r,"chars",{t:"chars",chars:tavChars(r,pl)}]);out.push([r,"trk",{t:"trk",trk:tavTrk(r,pl)}]);out.push([r,"map",{t:"map",map:fm}])})}
    if(TAV.scr){roles.forEach(r=>out.push([r,"scr",{t:"scr",scr:TAV.scr}]));if(TAV.scr.mode==="img")give(TAV.scr.id,roles)}
    Object.keys(TAV.scrp).forEach(r=>{if(!roles.includes(r))return;const s=TAV.scrp[r];out.push([r,"scrp",{t:"scrp",scr:s}]);if(s.mode==="img")give(s.id,[r])});
    await tavGrant(grant);
    const groups={};out.forEach(([r,t,o])=>{const s=JSON.stringify(o),k=r+"|"+t;if(TAV.last[k]===s)return;TAV.last[k]=s;const g=t+"\n"+s;(groups[g]=groups[g]||{t,s,r:[]}).r.push(r)});
    for(const g of Object.values(groups))await appInvoke("tavolo_invia",{ruoli:g.r,tipo:g.t,dati:g.s,tieni:true})}
  catch(e){console.warn("Tavolo:",e)}
  finally{TAV.busy=false;if(TAV.again){TAV.again=false;tavSoon()}}}
/* messaggi della vista giocatori delle Mappe: quelli dei gesti vanno subito a chi guarda quella mappa */
function tavFwd(mid,msg,tieni,ok){const rs=Object.keys(TAV.rm).filter(r=>TAV.rm[r]===mid&&(!ok||ok(r)));if(!rs.length)return;
  appInvoke("tavolo_invia",{ruoli:rs,tipo:msg.t,dati:JSON.stringify(msg),tieni:!!tieni}).catch(()=>{})}
/* i telefoni hanno quell'elemento e lo vedrebbero anche nella posizione p? */
function tavSeesAt(mid,oid,p){const s=TAV.objs[mid];if(!s||!s.has(oid))return false;const m=tavMapGet(mid),o=m&&(m.objects||[]).find(x=>x&&x.id===oid);
  return!!o&&tavSeesFn(m,TAV.N||(TAV.N=tavNames()))(Object.assign({},o,{x:+p.x,y:+p.y}))}
function tavMsg(d){if(!d||typeof d!=="object"||!TAV.lead)return;
  if(d.t==="map"&&d.map&&d.map.id){TAV.live[d.map.id]=d.map;const c=tavCfg();if(c.tv!==d.map.id){c.tv=d.map.id;dbSet("tavolo",c)}if(TAV.on)tavSoon();return}
  if(!TAV.on)return;
  /* un token trascinato nella nebbia o al buio: la posizione non parte (al rilascio la mappa rifatta lo toglie dai telefoni) */
  if(d.t==="mv"){const m=TAV.live[d.id],o=m&&(m.objects||[]).find(x=>x.id===d.o);if(o){o.x=d.x;o.y=d.y}if(tavSeesAt(d.id,d.o,d))tavFwd(d.id,{t:"mv",id:d.id,o:d.o,x:d.x,y:d.y})}
  /* percorso del movimento misurato: solo verso chi vede quel token, e solo se si vedono partenza e arrivo */
  if(d.t==="mvp"){const s=TAV.objs[d.id];if(s&&s.has(d.o))tavFwd(d.id,{t:"mvp",id:d.id,o:d.o,p:d.p&&d.p.a&&d.p.b&&tavSeesAt(d.id,d.o,d.p.a)&&tavSeesAt(d.id,d.o,d.p.b)?{a:d.p.a,b:d.p.b,tot:d.p.tot,spd:d.p.spd}:null})}
  else if(d.t==="fog"&&Array.isArray(d.shown)){const m=TAV.live[d.id];if(m&&m.fog)m.fog.shown=d.shown;tavFwd(d.id,{t:"fog",id:d.id,shown:d.shown})}
  else if(d.t==="ar"&&Array.isArray(d.areas)){const m=TAV.live[d.id],shown=m?tavShownFn(m):()=>true;
    tavFwd(d.id,{t:"ar",id:d.id,areas:d.areas.filter(a=>a&&a.vis!=="dm"&&shown(Math.floor(a.x),Math.floor(a.y))).map(a=>{const c=Object.assign({},a);delete c.fx;return c})})}
  else if(d.t==="ping")tavFwd(d.id,{t:"ping",id:d.id,x:+d.x,y:+d.y})
  else if(d.t==="view")tavFwd(d.id,d.auto?{t:"view",id:d.id,auto:true}:{t:"view",id:d.id,x:+d.x,y:+d.y,w:+d.w,h:+d.h},true)
  else if(d.t==="scr"&&d.scr){TAV.scr=d.scr;tavSoon(0)}
  else if(d.t==="scrp"&&d.scr){if(d.to==="all")tavRoles().forEach(r=>{TAV.scrp[r]={mode:"map"}});else(Array.isArray(d.to)?d.to:[]).forEach(r=>{TAV.scrp[r]=d.scr});tavSoon(0)}}
/* ---- richieste dai telefoni ----
   Il telefono non cambia nulla da sé: manda richieste, che arrivano qui col ruolo del suo codice (il PG di quel telefono).
   Elenco chiuso, valori controllati, solo sul proprio PG; lo spettatore non può nulla. Si applicano subito alla scheda
   (e alla riga del tracker, se il PG è nel combattimento); il master le vede nel registro e può annullarle. */
const TAV_PIPS=["hd","pact","slot","dsS","dsF","res"];
let TAV_LOG=[];
/* risorsa della scheda: nome semplice, mai quelli di ogni oggetto JS (constructor…), e al massimo 60 per PG */
const tavResOk=(p,k)=>typeof k==="string"&&/^[\w-]{1,40}$/.test(k)&&!(k in{})&&(k in(p.res||{})||Object.keys(p.res||{}).length<60);
const tavInt=(v,a,b)=>{v=Math.round(+v);return isFinite(v)&&v>=a&&v<=b?v:null};
function tavWrite(n,v){dbSet(n,v);try{window.dispatchEvent(new StorageEvent("storage",{key:dbKey(n)}))}catch(e){}}
function tavApply(ruolo,q){if(!q||typeof q!=="object"||ruolo===TAV_SP)return null;
  const list=dbGet("chars",[]),it=Array.isArray(list)&&list.find(c=>c&&c.id===ruolo&&c.data);if(!it)return null;
  const T=dbGet("encTrk",null),row=T&&Array.isArray(T.list)?T.list.find(u=>u&&u.pc&&u.charId===ruolo):null;
  const p=it.data.play=it.data.play||{},st=it.st||{},name=it.name||st.name||"PG",hpM=row&&row.hpMax?row.hpMax:+st.hpM||0;
  const before={play:JSON.stringify(p),row:row?JSON.stringify(row):null,init:row?row.init:null};let txt="",trk=false;
  if(q.a==="hp"){const d=tavInt(q.d,-999,999);if(d==null||!d)return null;const cur=row&&row.hp!=null?row.hp:p.hp!=null?p.hp:hpM;
    const v=Math.max(0,hpM?Math.min(hpM,cur+d):cur+d);p.hp=v;if(row){row.hp=v;trk=true}txt=`${d>0?"+":"−"}${Math.abs(d)} PF (${v}${hpM?"/"+hpM:""})`}
  else if(q.a==="thp"){const d=tavInt(q.d,-999,999);if(d==null||!d)return null;const cur=row?row.thp||0:p.thp||0,v=Math.max(0,cur+d);p.thp=v;if(row){row.thp=v;trk=true}txt=`PF temporanei ${v}`}
  else if(q.a==="pip"){const f=q.f,k=tavInt(q.k,0,40);if(!TAV_PIPS.includes(f)||k==null)return null;
    const tog=c=>(c||0)===k+1?k:k+1;
    if(f==="slot"){const l=tavInt(q.l,1,9);if(l==null)return null;p.slots=p.slots||{};p.slots[l]=tog(p.slots[l]);txt=`slot di ${l}° livello spesi: ${p.slots[l]}`}
    else if(f==="res"){if(!tavResOk(p,q.l))return null;p.res=p.res||{};p.res[q.l]=tog(p.res[q.l]);txt=`risorsa ${q.l}: ${p.res[q.l]} usate`}
    else if((f==="dsS"||f==="dsF")&&row){row[f]=tog(row[f]);p[f]=row[f];trk=true;txt=`TS contro morte: ${row.dsS||0}✓ ${row.dsF||0}✗`}
    else{p[f]=tog(p[f]);txt=f==="hd"?`dadi vita spesi: ${p.hd}`:f==="pact"?`slot del patto spesi: ${p.pact}`:`TS contro morte: ${p.dsS||0}✓ ${p.dsF||0}✗`}}
  else if(q.a==="res"){const d=tavInt(q.d,-100,100),mx=tavInt(q.max,0,999);if(d==null||mx==null||!tavResOk(p,q.key))return null;
    p.res=p.res||{};p.res[q.key]=Math.max(0,Math.min(mx,(p.res[q.key]||0)+d));txt=`${q.key}: ${mx-p.res[q.key]}/${mx} rimasti`}
  else if(q.a==="insp"){if(!p.insp)return null;p.insp=false;txt="spende l'ispirazione"}
  else if(q.a==="init"){const v=tavInt(q.v,-20,60);if(v==null||!row||row.init!=null||T.turn>=0)return null;row.init=v;trk=true;txt=`iniziativa ${v}`}
  else if(q.a==="roll"){const tot=tavInt(q.tot,-99,999);if(tot==null)return null;const l=String(q.l||"Tiro").slice(0,60),d=String(q.txt||"").slice(0,80);
    const r={who:name,l,d,tot,nat:tavInt(q.nat,1,20)};tavRoll(r);return r}
  else return null;
  if(st&&q.a!=="init"){st.hpC=p.hp!=null?p.hp:st.hpC;st.thp=p.thp||0}
  tavWrite("chars",list);if(trk)tavWrite("encTrk",T);
  const e={t:Date.now(),who:name,txt,undo:()=>{const L=dbGet("chars",[]),I=L.find(c=>c&&c.id===ruolo);if(I&&I.data){I.data.play=JSON.parse(before.play);if(I.st){I.st.hpC=I.data.play.hp!=null?I.data.play.hp:I.st.hpC;I.st.thp=I.data.play.thp||0}tavWrite("chars",L)}
    if(before.row){const TT=dbGet("encTrk",null),i=TT&&Array.isArray(TT.list)?TT.list.findIndex(u=>u&&u.id===JSON.parse(before.row).id):-1;if(i>=0){TT.list[i]=JSON.parse(before.row);tavWrite("encTrk",TT)}}}};
  TAV_LOG.unshift(e);TAV_LOG=TAV_LOG.slice(0,40);
  if(typeof uiUndo==="function")uiUndo(`📱 ${name}: ${txt}`,()=>{e.undo();e.undone=true;tavLogRender()});tavLogRender();return e}
/* tiro dal telefono: nel registro, come avviso al master e per qualche secondo sulla TV */
function tavRoll(r){const s=`🎲 ${r.who} · ${r.l}: ${r.tot}${r.nat===20?" ⭐":r.nat===1?" 💀":""}`;TAV_LOG.unshift({t:Date.now(),who:r.who,txt:`${r.l}: ${r.d} = ${r.tot}`,roll:true});TAV_LOG=TAV_LOG.slice(0,40);
  if(r.nat===20||r.nat===1)sessNote("roll",`${r.who} · ${r.l}: ${r.nat===20?"20":"1"} naturale`);
  if(typeof uiNote==="function")uiNote(s,5000);if(TAV_BC)try{TAV_BC.postMessage({t:"roll",who:r.who,l:r.l,d:r.d,tot:r.tot,nat:r.nat})}catch(e){}tavLogRender()}
async function tavReqPoll(){clearTimeout(TAV.rq);TAV.rq=null;if(!TAV.lead||!TAV.on)return;let r=[];try{r=await appInvoke("tavolo_richieste")||[]}catch(e){}
  r.forEach(x=>{if(!Array.isArray(x))return;let q=null;try{q=JSON.parse(x[1])}catch(e){}try{tavApply(String(x[0]),q)}catch(e){console.warn("Tavolo:",e)}});
  TAV.rq=setTimeout(tavReqPoll,500)}
function tavLogRender(){const el=document.getElementById("tavLog");if(!el)return;
  el.innerHTML=TAV_LOG.length?TAV_LOG.slice(0,12).map((e,i)=>`<div class="tav-lr${e.undone?" undone":""}"><span>${new Date(e.t).toLocaleTimeString("it-IT",{hour:"2-digit",minute:"2-digit"})}</span> <b>${uiEsc(e.who)}</b> ${uiEsc(e.txt)}${e.undo&&!e.undone?` <button type="button" class="btn small" data-u="${i}">Annulla</button>`:""}</div>`).join(""):'<div class="tav-lr">Ancora nulla dai telefoni.</div>'}
/* la finestra che fa il lavoro controlla ogni pochi secondi se il tavolo è aperto */
async function tavPoll(){clearTimeout(TAV.poll);if(!TAV.lead)return;let s=null;try{s=await appInvoke("tavolo_stato")}catch(e){}
  const on=!!(s&&s.attivo);TAV.info=s;
  if(on&&!TAV.on){TAV.on=true;Object.assign(TAV,{last:{},keysS:"",imgR:{},bgm:{},imgs:new Set((s.imgs||[]).filter(i=>i.indexOf("lanbg_")!==0))});
    const old=(s.imgs||[]).filter(i=>i.indexOf("lanbg_")===0);if(old.length)appInvoke("tavolo_img_elimina",{ids:old}).catch(()=>{});tavSoon(0)}
  else if(!on)TAV.on=false;
  if(TAV.on&&!TAV.rq)tavReqPoll();
  TAV.poll=setTimeout(tavPoll,4000)}
function tavDirty(n){if(TAV.lead&&TAV.on&&["chars","maps","encTrk","tavolo","npcs","encHb"].includes(n))tavSoon()}
/* ---- pannello «Il tavolo sui telefoni» ---- */
let TAV_QR={},TAV_UI=null;
function tavCss(){if(document.getElementById("tavCss"))return;const st=document.createElement("style");st.id="tavCss";st.textContent=`
.tav-ov{position:fixed;inset:0;z-index:300;background:rgba(10,7,4,.78);backdrop-filter:blur(3px);display:flex;align-items:flex-start;justify-content:center;padding:24px 14px;overflow:auto}
.tav-box{background:linear-gradient(160deg,#2a2013,#1c150c);border:1px solid var(--gold,#c9a227);border-radius:14px;max-width:980px;width:100%;padding:18px 20px;color:#ece2d0;box-shadow:0 10px 40px rgba(0,0,0,.6)}
.tav-box h3{font-family:var(--font-display,Georgia);color:#eccb62;margin:0 0 6px;letter-spacing:1.5px}
.tav-box p{margin:6px 0;color:#cbbd9f;font-size:.9rem}.tav-st{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;padding:10px;border:1px solid #4a3826;border-radius:10px;background:#171008}
.tav-h4{margin:12px 0 4px;font-size:.9rem;color:#eccb62}.tav-log{max-height:180px;overflow:auto;font-size:.82rem;border:1px solid rgba(201,162,39,.25);border-radius:8px;padding:4px 8px}
.tav-lr{display:flex;gap:6px;align-items:center;padding:3px 0;border-bottom:1px solid rgba(201,162,39,.12)}.tav-lr:last-child{border-bottom:0}.tav-lr>span{color:#8a7a5a}.tav-lr .btn{margin-left:auto}.tav-lr.undone{opacity:.5;text-decoration:line-through}
.tav-st b{color:#eccb62}.tav-st select{max-width:200px}.tav-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:#6b5a45;margin-right:6px;vertical-align:middle}.tav-dot.on{background:#5fbf6a;box-shadow:0 0 6px #5fbf6a}
.tav-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px;margin-top:10px}
.tav-card{border:1px solid #4a3826;border-radius:12px;padding:10px;background:#211810;display:flex;flex-direction:column;gap:6px;align-items:center;text-align:center}
.tav-card h4{margin:0;font-family:var(--font-display,Georgia);color:#eccb62;font-size:1rem}.tav-card small{color:#a89878}
.tav-qr{background:#fff;border-radius:8px;padding:4px;width:170px;height:170px;cursor:zoom-in}.tav-qr svg{width:100%;height:100%;display:block}
.tav-qr.big{position:fixed;inset:0;margin:auto;width:min(86vw,86vh);height:min(86vw,86vh);z-index:310;cursor:zoom-out;box-shadow:0 0 0 100vmax rgba(0,0,0,.85)}
.tav-off{width:170px;height:170px;border:1px dashed #4a3826;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#6b5a45;font-size:.8rem;padding:10px}
.tav-card select{width:100%}.tav-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}.tav-sep{display:flex;gap:8px;align-items:center;margin:8px 0}`;document.head.appendChild(st)}
async function tavQr(url){if(!TAV_QR[url])TAV_QR[url]=await appInvoke("tavolo_qr",{testo:url});return TAV_QR[url]}
function tavOpen(){if(!IN_APP)return;if(typeof hmCloseAll==="function")hmCloseAll();tavCss();tavKeys();
  const old=document.getElementById("tavOv");if(old)old.remove();
  const ov=document.createElement("div");ov.className="tav-ov";ov.id="tavOv";ov.innerHTML=`<div class="tav-box" role="dialog" aria-modal="true" aria-labelledby="tavT"><div id="tavBody">…</div>
    <div class="tav-btns"><button type="button" class="btn" data-x="1">Chiudi la finestra</button></div></div>`;
  document.body.appendChild(ov);TAV_UI={ov,ip:"",s:null,sig:""};
  const close=()=>{clearInterval(TAV_UI&&TAV_UI.iv);ov.remove();TAV_UI=null;document.removeEventListener("keydown",key,true)};
  const key=e=>{if(e.key!=="Escape")return;e.preventDefault();e.stopPropagation();const big=ov.querySelector(".tav-qr.big");if(big)big.classList.remove("big");else close()};
  document.addEventListener("keydown",key,true);
  ov.addEventListener("mousedown",e=>{if(e.target===ov)close()});
  ov.addEventListener("click",async e=>{const q=e.target.closest(".tav-qr");if(q){q.classList.toggle("big");return}
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.x){close();return}
    if(b.dataset.u!=null){const l=TAV_LOG[+b.dataset.u];if(l&&l.undo&&!l.undone){l.undo();l.undone=true;tavLogRender()}return}
    if(b.dataset.a==="on"){b.disabled=true;try{await appInvoke("tavolo_avvia",{chiavi:tavKeys()})}catch(err){b.disabled=false;uiAlert(String(err).slice(0,300),{title:"⚠ Il tavolo non si è aperto"});return}
      if(TAV_BC2)TAV_BC2.postMessage({t:"on"});tavPoll();tavRefresh(true);return}
    if(b.dataset.a==="off"){await appInvoke("tavolo_ferma").catch(()=>{});if(TAV_BC2)TAV_BC2.postMessage({t:"on"});tavPoll();tavRefresh(true);uiNote("📱 Tavolo chiuso: i telefoni non ricevono più nulla");return}
    if(b.dataset.regen){const r=b.dataset.regen,nm=r===TAV_SP?"lo spettatore":"«"+(b.dataset.n||"")+"»";
      if(!await uiConfirm(`Il QR attuale di ${nm} smetterà di funzionare e il dispositivo collegato verrà scollegato. Serve un QR nuovo.`,{title:"↻ Rigenerare il codice?",yes:"Rigenera"}))return;
      const c=tavCfg();c.tok[r]=tavNewTok();dbSet("tavolo",c);await tavRekey();tavRefresh(true);uiNote("↻ Nuovo codice per "+nm)}});
  ov.addEventListener("change",async e=>{const t=e.target;
    if(t.id==="tavSep"){const c=tavCfg();c.sep=t.checked;dbSet("tavolo",c);tavRefresh(true)}
    else if(t.id==="tavIp"){TAV_UI.ip=t.value;tavRefresh(true)}
    else if(t.dataset.map){const c=tavCfg();if(t.value)c.map[t.dataset.map]=t.value;else delete c.map[t.dataset.map];dbSet("tavolo",c)}});
  tavRefresh(true);TAV_UI.iv=setInterval(()=>tavRefresh(false),2000);
  setTimeout(()=>{const f=ov.querySelector("button[data-a]");if(f)f.focus()},30)}
/* nuovi codici al server subito, senza aspettare la finestra che fa il lavoro */
async function tavRekey(){try{const s=await appInvoke("tavolo_stato");if(s&&s.attivo)await appInvoke("tavolo_avvia",{chiavi:tavKeys()})}catch(e){}}
async function tavRefresh(full){if(!TAV_UI)return;let s=null;try{s=await appInvoke("tavolo_stato")}catch(e){}if(!TAV_UI)return;s=s||{attivo:false,ips:[]};
  const sig=JSON.stringify([s.attivo,s.porta,s.ips,TAV_UI.ip]);
  if(!full&&sig===TAV_UI.sig){/* solo i pallini dei dispositivi collegati */
    TAV_UI.ov.querySelectorAll("[data-dot]").forEach(el=>{const n=(s.collegati||{})[el.dataset.dot]||0;el.querySelector(".tav-dot").classList.toggle("on",n>0);
      el.querySelector("span:last-child").textContent=n?(n===1?"collegato":n+" dispositivi collegati"):"non collegato"});return}
  TAV_UI.sig=sig;const c=tavCfg(),ips=s.ips||[];if(!ips.includes(TAV_UI.ip))TAV_UI.ip=ips[0]||"";
  const base=s.attivo&&TAV_UI.ip?`http://${TAV_UI.ip}:${s.porta}/tavolo/?k=`:"",maps=tavMaps(),pcs=tavPcs();
  const card=(r,name,sub)=>{const n=(s.collegati||{})[r]||0,mapSel=c.sep&&r!==TAV_SP?`<select data-map="${uiEsc(r)}" aria-label="Mappa di ${uiEsc(name)}"><option value="">Segue la TV</option>${maps.map(m=>`<option value="${uiEsc(m.id)}" ${c.map[r]===m.id?"selected":""}>${uiEsc(m.name||"Mappa")}</option>`).join("")}</select>`:"";
    return`<div class="tav-card"><h4>${uiEsc(name)}</h4><small>${sub}</small>${base?`<div class="tav-qr" data-qr="${uiEsc(base+encodeURIComponent(c.tok[r]||""))}" title="Clicca per ingrandire"></div>`:`<div class="tav-off">Apri il tavolo per vedere il QR</div>`}
      <small data-dot="${uiEsc(r)}"><span class="tav-dot ${n?"on":""}"></span><span>${n?(n===1?"collegato":n+" dispositivi collegati"):"non collegato"}</span></small>${mapSel}
      <button type="button" class="btn small" data-regen="${uiEsc(r)}" data-n="${uiEsc(name)}" title="Il QR attuale smette di funzionare (per esempio se un giocatore lascia il gruppo)">↻ Rigenera il codice</button></div>`};
  TAV_UI.ov.querySelector("#tavBody").innerHTML=`<h3 id="tavT">📱 Il tavolo sui telefoni</h3>
    <p>I giocatori inquadrano il QR del proprio personaggio e seguono la partita dal telefono o dal tablet, con la mappa come sulla TV, l'ordine di iniziativa e la propria scheda. Dalla scheda segnano PF, slot, risorse e TS contro morte del proprio PG e tirano i dadi; l'iniziativa la tirano quando il tracker ha il loro PG senza iniziativa. Le modifiche arrivano subito: le trovi qui sotto, con «Annulla». Il QR resta valido anche le volte successive, finché non lo rigeneri.</p>
    <div class="tav-st">${s.attivo?`<span><span class="tav-dot on"></span><b>Tavolo aperto</b> su</span>${ips.length>1?`<select id="tavIp" aria-label="Indirizzo del PC sulla rete">${ips.map(i=>`<option ${i===TAV_UI.ip?"selected":""}>${uiEsc(i)}</option>`).join("")}</select>`:`<b>${uiEsc(TAV_UI.ip||"—")}</b>`}<span>porta ${uiEsc(s.porta)}</span>
      <button type="button" class="btn danger" data-a="off" style="margin-left:auto">⏹ Chiudi il tavolo</button>`
      :`<span><span class="tav-dot"></span><b>Tavolo chiuso</b></span><button type="button" class="btn gold" data-a="on" style="margin-left:auto">📱 Apri il tavolo ai telefoni</button>`}</div>
    ${s.attivo&&s.porta!==7337?`<p>⚠ La porta 7337 è occupata da un altro programma: il tavolo usa la ${uiEsc(s.porta)}, quindi chi si era già collegato deve inquadrare di nuovo il QR.</p>`:""}
    ${s.attivo&&!ips.length?`<p>⚠ Il PC non sembra collegato a una rete: i telefoni devono essere sulla stessa Wi-Fi.</p>`:""}
    <label class="tav-sep"><input type="checkbox" id="tavSep" ${c.sep?"checked":""}> Mappe separate: scegli per ogni PG quale mappa vede (altrimenti tutti seguono la TV)</label>
    ${s.attivo?`<h4 class="tav-h4">Dai telefoni</h4><div id="tavLog" class="tav-log"></div>`:""}
    <div class="tav-grid">${pcs.map(p=>card(p.id,tavPcName(p),uiEsc(p.info||"Personaggio"))).join("")}${card(TAV_SP,"Spettatore","Mappa e iniziativa, senza scheda")}</div>
    ${pcs.length?"":`<p>In questa campagna non ci sono ancora PG: si creano nelle Schede PG.</p>`}
    <p style="font-size:.8rem">Telefoni e PC devono essere sulla stessa rete Wi-Fi. La prima volta Windows chiede se consentire l'app nel firewall: va consentita sulle <b>reti private</b>. Il tavolo si chiude da qui o chiudendo l'app; se l'indirizzo del PC cambia, i QR vanno inquadrati di nuovo.</p>`;
  tavLogRender();
  for(const el of TAV_UI.ov.querySelectorAll("[data-qr]")){try{el.innerHTML=await tavQr(el.dataset.qr)}catch(e){el.textContent="QR non disponibile"}}}
function tavMenu(){const m=document.querySelector("#snData .hmenu-list");if(!m||!IN_APP)return;let b=document.getElementById("snTavolo");
  if(!b){b=document.createElement("div");b.id="snTavolo";const up=document.getElementById("snAppUpd")||document.getElementById("snAppDir");m.insertBefore(b,up?up.nextSibling:m.firstChild)}
  b.innerHTML=`<button class="mi-it" role="menuitem" onclick="tavOpen()">📱 Il tavolo sui telefoni</button><div class="mi-sep"></div>`}
function tavInit(){if(!IN_APP||!window.__TAURI_INTERNALS__||!window.__TAURI_INTERNALS__.invoke)return;tavMenu();setTimeout(tavMenu,800);
  try{TAV_BC=new BroadcastChannel("dnd5e-maps");TAV_BC.addEventListener("message",e=>tavMsg(e.data))}catch(e){}
  try{TAV_BC2=new BroadcastChannel("antro-tavolo");TAV_BC2.addEventListener("message",()=>tavPoll())}catch(e){}
  window.addEventListener("storage",e=>{const n=Object.keys(STORE).find(k=>STORE[k]===e.key);if(n)tavDirty(n)});
  if(navigator.locks&&navigator.locks.request)navigator.locks.request("antro-tavolo",()=>{TAV.lead=true;tavPoll();return new Promise(()=>{})}).catch(()=>{});
  else{TAV.lead=true;tavPoll()}}
if(IN_APP){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",tavInit);else setTimeout(tavInit,0)}
