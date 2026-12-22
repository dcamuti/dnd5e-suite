/* ================= SESSIONE IN CORSO (codice comune) =================
   Dal Diario, «Inizia la sessione» crea la voce della serata e accende l'annotazione; «Chiudi la sessione» propone un
   riepilogo da rivedere. Nel frattempo le pagine annotano qui (storage «sessLog», legato alla campagna):
   mappe aperte, combattimenti conclusi con i PE, tiri memorabili (20 e 1 naturali) dai telefoni e dal master.
   Le novità del Diario (NPC, luoghi, agganci aggiunti o risolti) si ricavano alla chiusura confrontando con l'inizio.
   sessLog = {live:{id, start, snap:{npcs:[id], places:[id], hooks:{id:done}}}, log:[{t, k:"map"|"combat"|"roll", txt}]} */
function sessGet(){const s=dbGet("sessLog",null);return s&&s.live&&s.live.id?s:null}
function sessNote(k,txt){const s=sessGet();if(!s||!["map","combat","roll"].includes(k))return;s.log=Array.isArray(s.log)?s.log:[];txt=String(txt||"").slice(0,300);if(!txt)return;
  const last=s.log[s.log.length-1];if(last&&last.k===k&&last.txt===txt)return;
  s.log.push({t:Date.now(),k,txt});
  /* oltre 400 righe escono prima i tiri più vecchi: tanti tiri dai telefoni non cancellano mappe e combattimenti */
  while(s.log.length>400){const i=s.log.findIndex(e=>e&&e.k==="roll");s.log.splice(i<0?0:i,1)}dbSet("sessLog",s)}
/* riepilogo della serata, come testo da rivedere */
function sessRecap(D,s){const L=Array.isArray(s.log)?s.log:[],sn=s.live.snap||{},out=[];
  const mins=Math.max(1,Math.round((Date.now()-(+s.live.start||Date.now()))/60000)),dur=mins>=60?`${Math.floor(mins/60)} h ${mins%60} min`:`${mins} min`;
  out.push(`— 📜 Riepilogo della sessione (${dur}) —`);
  const maps=[...new Set(L.filter(e=>e.k==="map").map(e=>e.txt))];if(maps.length)out.push("Mappe: "+maps.join(" → "));
  const cb=L.filter(e=>e.k==="combat");if(cb.length)out.push("Combattimenti:\n"+cb.map(e=>"• "+e.txt).join("\n"));
  const rl=L.filter(e=>e.k==="roll");if(rl.length)out.push("Tiri memorabili:\n"+rl.map(e=>"• "+e.txt).join("\n"));
  const was=new Set(sn.npcs||[]),wasP=new Set(sn.places||[]),wasH=sn.hooks||{};
  const nN=(D.npcs||[]).filter(n=>n&&!was.has(n.id)).map(n=>n.name||n.title||"").filter(Boolean);
  const nP=(D.places||[]).filter(p=>p&&!wasP.has(p.id)).map(p=>p.name||p.title||"").filter(Boolean);
  const nH=(D.hooks||[]).filter(h=>h&&!(h.id in wasH)&&h.text).map(h=>h.text),dH=(D.hooks||[]).filter(h=>h&&h.done&&(h.id in wasH)&&!wasH[h.id]&&h.text).map(h=>h.text);
  if(nN.length)out.push("Nuovi PNG: "+nN.join(", "));if(nP.length)out.push("Nuovi luoghi: "+nP.join(", "));
  if(nH.length)out.push("Nuovi agganci:\n"+nH.map(t=>"• "+t).join("\n"));if(dH.length)out.push("Agganci risolti:\n"+dH.map(t=>"• "+t).join("\n"));
  const P=planOf(D).items,pd=P.filter(x=>x.done),pl=P.filter(x=>!x.done);
  if(pd.length)out.push("Dalla scaletta:\n"+pd.map(x=>"✓ "+planLabel(x)).join("\n"));
  if(pl.length)out.push("Resta per la prossima volta:\n"+pl.map(x=>"• "+planLabel(x)).join("\n"));
  if(out.length===1)out.push("Nessun evento annotato.");
  return out.join("\n")}
/* ---- PROSSIMA SESSIONE: la scaletta preparata nel Diario (diary.next), che durante la sessione si apre dalla barra di ogni pagina ----
   diary.next = {items:[{id, k:"scene", text, done} | {id, k:"link", grp, title, sub, u, done}]}
   u = indirizzo dell'elemento come lo dà la ricerca (gsIndex), senza la radice della suite: «maps/index.html#open=…» */
function planUrlOk(u){return/^(characters|npcs|encounters|world|journal|puzzles|maps)\/index\.html#[A-Za-z0-9_.!~*'()%=&-]*$/.test(String(u||""))}
function planOf(D){const n=D&&D.next&&typeof D.next==="object"&&!Array.isArray(D.next)?D.next:{};
  const items=(Array.isArray(n.items)?n.items:[]).filter(x=>x&&typeof x.id==="string"&&/^[\w-]+$/.test(x.id)&&(x.k==="scene"||(x.k==="link"&&planUrlOk(x.u))));
  if(D&&typeof D==="object"){n.items=items;D.next=n}return{items}}
function planLabel(x){return x.k==="link"?`${x.title||"?"} (${x.grp||""})`:String(x.text||"").trim()||"Scena senza titolo"}
/* spunta di una voce, da qualunque pagina: scrive nel Diario e avvisa la pagina (il Diario ricarica i suoi dati) */
function planTick(id,on){const D=dbGet("diary",{})||{},it=planOf(D).items.find(x=>x.id===id);if(!it)return;it.done=on!==false;dbSet("diary",D);planChanged()}
function planChanged(){if(typeof onPlanChange==="function")onPlanChange();planBtn()}
/* apre l'elemento collegato; durante la sessione lo segna come fatto */
function planGo(id){const D=dbGet("diary",{})||{},it=planOf(D).items.find(x=>x.id===id);if(!it||it.k!=="link")return;
  if(sessGet()&&!it.done){it.done=true;dbSet("diary",D);planChanged()}gsGo("/*@root*/"+it.u)}
function planItemsHtml(items,live){return items.map(x=>`<div class="pl-it${x.done?" done":""}"><label><input type="checkbox" onchange="planTick('${x.id}',this.checked)"${x.done?" checked":""} aria-label="Fatto: ${uiEsc(planLabel(x))}">`
  +(x.k==="link"?`<span><b>${uiEsc(x.title)}</b> <small>${uiEsc(x.grp)}${x.sub?" · "+uiEsc(x.sub):""}</small></span></label><button type="button" class="btn small" onclick="planGo('${x.id}')" title="${live?"Apri e segna come fatto":"Apri"}">↗ Apri</button>`
    :`<span>${uiEsc(planLabel(x))}</span></label>`)+`</div>`).join("")}
/* la scaletta dalla barra (durante la sessione) */
async function planOpen(){const D=dbGet("diary",{})||{},items=planOf(D).items;
  const inDiary=/\/journal\/(index\.html)?$/.test(location.pathname);
  const r=await uiDialog({title:"🗒 Scaletta della sessione",html:`<div class="pl-list">${items.length?planItemsHtml(items,!!sessGet()):'<p class="pl-empty">La scaletta è vuota: si prepara nel Diario, in «Prossima sessione».</p>'}</div>`,focusField:false,
    buttons:(inDiary?[]:[{label:"📖 Apri nel Diario",value:"dia"}]).concat([{label:"Chiudi",value:null,cancel:true,primary:true,kind:"gold"}])});
  if(r&&r.value==="dia")gsGo("/*@root*/journal/index.html#prossima")}
/* pulsante «Scaletta» nella barra: c'è solo mentre la sessione è in corso e la scaletta ha almeno una voce */
function planBtn(){const b=document.getElementById("snPlan");if(!b)return;const items=sessGet()?planOf(dbGet("diary",{})||{}).items:[];
  b.hidden=!items.length;const d=items.filter(x=>x.done).length,c=b.querySelector(".pl-n");if(c)c.textContent=d+"/"+items.length;
  b.setAttribute("aria-label",`Scaletta della sessione: ${d} di ${items.length} fatte`)}
(function(){const nav=document.querySelector(".suite-nav");if(!nav||document.getElementById("snPlan"))return;
  const b=document.createElement("button");b.type="button";b.id="snPlan";b.className="btn sn-plan";b.title="Scaletta della sessione in corso";b.hidden=true;
  b.innerHTML='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5h8" /><path d="M13 12h8" /><path d="M13 19h8" /><path d="m3 17 2 2 4-4" /><rect x="3" y="4" width="6" height="6" rx="1" /></svg> <span class="lbl">Scaletta</span> <span class="pl-n"></span>';
  b.onclick=planOpen;nav.insertBefore(b,document.getElementById("snSearch")||document.getElementById("snData")||null);planBtn();
  window.addEventListener("storage",e=>{if(e.key===dbKey("sessLog")||e.key===dbKey("diary"))planBtn()})})();
