/* ================= APP PER WINDOWS: DATI SU FILE (uguale in tutti i tool) =================
   Solo nell'app (Antro del Master). I dati restano nel localStorage come nel sito, e in più una copia sempre aggiornata
   va nella cartella scelta dall'utente: antro.json (dati comuni e registro), campagne/<id>.json (una per campagna),
   immagini/ (indice.json e un file per immagine). L'app fa una copia di sicurezza a ogni avvio (src-tauri/src/dati.rs).
   - Ogni modifica (dbSet, immagini) programma una sincronizzazione dopo poco; si scrive solo ciò che è cambiato.
   - All'avvio dell'app si confronta la cartella con i dati dell'app: se la cartella è più recente (altro PC) o l'app è vuota,
     si propone di caricarla; altrimenti vince l'app.
   - Se un file è stato cambiato da fuori mentre l'app è aperta, la scrittura si ferma e si chiede cosa fare. */
const APP_SYNC_KEY="dnd5e_app_sync";/* data (ms) dell'ultima sincronizzazione riuscita, per riconoscere modifiche da un altro PC */
const APP_COMMON=Object.keys(STORE).filter(n=>!CAMP_DATA.includes(n)).map(n=>STORE[n]);
let APP_DIR=null,APP_T=null,APP_BUSY=false,APP_AGAIN=false,APP_STOP=false;
const appInvoke=(cmd,args)=>window.__TAURI_INTERNALS__.invoke(cmd,args||{});
function appDirty(){if(!IN_APP||!APP_DIR||APP_STOP)return;clearTimeout(APP_T);APP_T=setTimeout(()=>{APP_T=null;appSync()},1200)}
/* contenuto dei file, dallo stato attuale del localStorage */
function appFiles(){const ls=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
  const common={};APP_COMMON.forEach(k=>{if(k===STORE.lastBackup)return;const v=ls(k);if(v!=null)common[k]=v});
  const files={"antro.json":JSON.stringify({type:"antro_dati",ver:1,schema:DB_SCHEMA,store:common},null,1)};
  const reg=campReg(),keys=CAMP_DATA.map(n=>STORE[n]);
  reg.list.forEach(c=>{let st={};
    if(c.id===reg.cur)keys.forEach(k=>{const v=ls(k);if(v!=null)st[k]=v});
    else{try{st=JSON.parse(ls(CAMP_PARK+c.id)||"{}")||{}}catch(e){st={}}}
    files["campagne/"+c.id+".json"]=JSON.stringify({type:"antro_campagna",id:c.id,name:c.name,store:st},null,1)});
  return files}
const appExt=m=>({"image/png":"png","image/jpeg":"jpg","image/webp":"webp","image/gif":"gif"}[m]||"bin");
/* scrive ciò che è cambiato; false se un file è stato modificato da fuori (si chiede all'utente cosa fare) */
async function appSync(force){if(!IN_APP||!APP_DIR)return true;if(APP_BUSY){APP_AGAIN=true;return true}APP_BUSY=true;let last=0;
  try{const files=appFiles();
    for(const rel in files){const r=await appInvoke("dati_scrivi",{rel,text:files[rel],force:!!force});
      if(r.conflict){APP_STOP=true;appConflict(rel,r.mtime);return false}last=Math.max(last,r.mtime)}
    /* campagne eliminate: il loro file se ne va (resta nei backup) */
    for(const f of await appInvoke("dati_elenco",{rel:"campagne"}))if(/\.json$/.test(f.name)&&!files["campagne/"+f.name])await appInvoke("dati_elimina",{rel:"campagne/"+f.name});
    /* immagini: un file per immagine, scritto una volta; l'indice dice nomi e tipi */
    /* libreria non leggibile (IndexedDB bloccato): le immagini della cartella restano come sono, altrimenti verrebbero cancellate tutte */
    let imgs=null;try{imgs=await assetAll()}catch(e){}
    if(imgs){const have=new Set((await appInvoke("dati_elenco",{rel:"immagini"})).map(f=>f.name)),idx=[];
    for(const a of imgs){const fn=a.id+"."+appExt(a.mime);idx.push({id:a.id,file:fn,name:a.name,kind:a.kind,mime:a.mime,w:a.w,h:a.h,hash:a.hash||"",created:a.created||""});
      if(!have.has(fn)){const u=await blobToDataUrl(a.blob);await appInvoke("dati_scrivi_bin",{rel:"immagini/"+fn,b64:u.slice(u.indexOf(",")+1)})}}
    const keep=new Set(idx.map(x=>x.file).concat("indice.json"));
    for(const n of have)if(!keep.has(n)&&!/\.tmp$/.test(n))await appInvoke("dati_elimina",{rel:"immagini/"+n});
    const r=await appInvoke("dati_scrivi",{rel:"immagini/indice.json",text:JSON.stringify(idx,null,1),force:!!force});
    if(r.conflict){APP_STOP=true;appConflict("immagini/indice.json",r.mtime);return false}last=Math.max(last,r.mtime)}
    try{localStorage.setItem(APP_SYNC_KEY,String(Math.max(last,Date.now())))}catch(e){}
    return true}
  catch(e){console.error("Antro del Master: salvataggio nella cartella dei dati non riuscito",e);uiNote("⚠ Salvataggio nella cartella dei dati non riuscito: "+String(e&&e.message||e).slice(0,120),8000);return false}
  finally{APP_BUSY=false;if(APP_AGAIN){APP_AGAIN=false;appDirty()}}}
const appWhen=ms=>new Date(ms).toLocaleString("it-IT",{dateStyle:"short",timeStyle:"short"});
async function appConflict(rel,ms){
  const r=await uiDialog({title:"📁 Dati cambiati da un altro PC",text:`Il file «${rel}» nella cartella dei dati è stato modificato fuori da questa app (${appWhen(ms)}), per esempio da un altro PC con la stessa cartella su OneDrive.\n\nCosa vuoi tenere?`,
    buttons:[{label:"Carica quelli della cartella",value:"load"},{label:"Tieni quelli di questa app",value:"keep",primary:true,kind:"gold"}]});
  APP_STOP=false;if(r.value==="load")await appLoad();else await appSync(true)}
/* legge la cartella: null se non contiene dati della suite */
async function appRead(){const m=await appInvoke("dati_leggi",{rel:"antro.json"});if(!m)return null;
  let main;try{main=JSON.parse(m.text)}catch(e){return null}if(!main||main.type!=="antro_dati"||!main.store)return null;
  const camps={};let newest=m.mtime;
  for(const f of await appInvoke("dati_elenco",{rel:"campagne"})){if(!/^[\w-]+\.json$/.test(f.name))continue;
    const c=await appInvoke("dati_leggi",{rel:"campagne/"+f.name});if(!c)continue;
    try{const o=JSON.parse(c.text);if(o&&o.type==="antro_campagna"&&/^[\w-]+$/.test(o.id||""))camps[o.id]=o.store||{}}catch(e){}
    newest=Math.max(newest,c.mtime)}
  return{main,camps,newest}}
/* sostituisce i dati dell'app con quelli della cartella e ricarica la pagina */
async function appLoad(){const d=await appRead();if(!d){uiAlert("Nella cartella non ci sono dati di Antro del Master da caricare.");return}
  if(parseInt(d.main.schema,10)>DB_SCHEMA){uiAlert("I dati nella cartella sono stati salvati da una versione più recente dell'app: aggiorna l'app e riprova.");return}
  /* immagini prima dei dati: gli ID possono cambiare se la stessa immagine c'è già */
  let imgMap={};try{const ix=await appInvoke("dati_leggi",{rel:"immagini/indice.json"});const list=ix?JSON.parse(ix.text):[];const out=[];
    for(const x of Array.isArray(list)?list:[]){if(!x||!/^[\w-]+\.\w+$/.test(x.file||"")||!ASSET_MIME.includes(x.mime))continue;
      const b=await appInvoke("dati_leggi_bin",{rel:"immagini/"+x.file});if(b)out.push(Object.assign({},x,{data:"data:"+x.mime+";base64,"+b}))}
    imgMap=await mergeAssets(out)}catch(e){}
  const st=d.main.store,keys=CAMP_DATA.map(n=>STORE[n]);let reg=null;try{reg=JSON.parse(st[STORE.camps])}catch(e){}
  DB_LOCK=true;
  try{SUITE_KEYS.forEach(k=>{if(k===STORE.lastBackup)return;try{localStorage.removeItem(k)}catch(e){}});
    Object.keys(localStorage).filter(k=>k.indexOf(CAMP_PARK)===0).forEach(k=>localStorage.removeItem(k));
    Object.keys(st).forEach(k=>{if(APP_COMMON.includes(k)&&typeof st[k]==="string")localStorage.setItem(k,safeStoreVal(k,st[k]))});
    const fix=(k,v)=>safeStoreVal(k,k===STORE.maps?remapAssetIds(v,imgMap):v);
    Object.keys(d.camps).forEach(id=>{const c=d.camps[id],clean={};keys.forEach(k=>{if(typeof c[k]==="string")clean[k]=fix(k,c[k])});
      if(reg&&id===reg.cur)Object.keys(clean).forEach(k=>localStorage.setItem(k,clean[k]));else localStorage.setItem(CAMP_PARK+id,JSON.stringify(clean))});
    localStorage.setItem(APP_SYNC_KEY,String(Math.max(d.newest,Date.now())))}
  catch(e){DB_LOCK=false;uiAlert("⚠ Caricamento dei dati dalla cartella non riuscito: "+String(e&&e.message||e));return}
  campReg();location.reload()}
const appHasLocal=()=>SUITE_KEYS.some(k=>k!==STORE.camps&&k!==STORE.ui&&k!==STORE.lang&&k!==STORE.lastBackup&&localStorage.getItem(k)!=null)||Object.keys(localStorage).some(k=>k.indexOf(CAMP_PARK)===0);
/* confronto all'avvio, o dopo aver scelto una cartella */
async function appReconcile(chosen){const d=await appRead();
  if(!d){await appSync(true);if(chosen)uiNote("📁 Dati salvati nella cartella scelta");return}
  const last=parseInt(localStorage.getItem(APP_SYNC_KEY),10)||0,local=appHasLocal();
  if(!local){if(await uiConfirm(`Nella cartella dei dati ci sono dati di Antro del Master (salvati il ${appWhen(d.newest)}). Caricarli in questa app?`,{title:"📁 Dati trovati",yes:"Carica i dati"}))return appLoad();await appSync(true);return}
  if(chosen||!last||d.newest>last+2000){
    const r=await uiDialog({title:"📁 Quali dati tenere?",text:chosen||!last
        ?`La cartella contiene già dati di Antro del Master (salvati il ${appWhen(d.newest)}), diversi da quelli di questa app.`
        :`I dati nella cartella sono più recenti di quelli di questa app (salvati il ${appWhen(d.newest)}): probabilmente li hai cambiati da un altro PC.`,
      buttons:[{label:"Tieni quelli di questa app",value:"keep"},{label:"Carica quelli della cartella",value:"load",primary:true,kind:"gold"}]});
    if(r.value==="load")return appLoad();await appSync(true);return}
  await appSync(false)}
async function appChoose(){hmCloseAll();const dir=await appInvoke("dati_scegli");if(!dir)return;APP_DIR=dir;APP_STOP=false;appMenu();await appReconcile(true)}
/* voce del menu Dati */
function appMenu(){const m=document.querySelector("#snData .hmenu-list");if(!m||!IN_APP)return;let box=document.getElementById("snAppDir");
  if(!box){box=document.createElement("div");box.id="snAppDir";m.insertBefore(box,m.firstChild)}
  box.innerHTML=`<div class="mi-note">${APP_DIR?"Cartella dei dati: <b>"+uiEsc(APP_DIR)+"</b><br>Ogni modifica viene salvata lì; a ogni avvio una copia in backup/ (le ultime 10).":"I dati sono solo dentro l'app: scegli una cartella per averne una copia sempre aggiornata (anche su OneDrive)."}</div>
    <button class="mi-it" role="menuitem" onclick="appChoose()">📁 ${APP_DIR?"Cambia cartella dei dati":"Scegli la cartella dei dati"}</button>
    ${APP_DIR?`<button class="mi-it" role="menuitem" onclick="hmCloseAll();appInvoke('dati_apri')">📂 Apri la cartella dei dati</button>`:""}<div class="mi-sep"></div>`}
async function appInit(){if(!IN_APP||!window.__TAURI_INTERNALS__.invoke)return;
  let info;try{info=await appInvoke("dati_info")}catch(e){return}
  APP_DIR=info.cartella||null;appMenu();
  if(!APP_DIR){if(info.prima&&!uiPrefGet("appDirAsked",false)){uiPrefSet("appDirAsked",true);
      const r=await uiDialog({title:"📁 Dove salvare i dati?",text:"Antro del Master può tenere una copia sempre aggiornata dei dati in una cartella a tua scelta, anche sincronizzata con OneDrive, con una copia di sicurezza a ogni avvio. Così i dati restano anche se l'app viene disinstallata.\n\nPuoi sceglierla anche più avanti dal menu Dati.",
        buttons:[{label:"Più tardi",value:null,cancel:true},{label:"Scegli la cartella",value:"go",primary:true,kind:"gold"}]});
      if(r.value)appChoose()}return}
  if(info.prima)await appReconcile(false);else appDirty()}
if(IN_APP){window.addEventListener("pagehide",()=>{if(APP_T){clearTimeout(APP_T);APP_T=null;appSync()}});
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",appInit);else setTimeout(appInit,0)}
