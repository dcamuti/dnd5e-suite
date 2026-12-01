/* ================= APP PER WINDOWS: AGGIORNAMENTI (uguale in tutti i tool) =================
   Solo nell'app. Una volta al giorno, all'apertura della finestra principale, si chiede all'app se su GitHub c'è una Release
   più recente (src-tauri/src/agg.rs); se c'è, si propone di installarla. Dal menu Dati il controllo si fa anche a mano.
   Senza connessione il controllo automatico tace. */
let APP_VER="";
async function appUpdCheck(manual){if(!IN_APP)return;hmCloseAll();
  if(manual)uiNote("⟳ Controllo degli aggiornamenti…",3000);
  let u;try{u=await appInvoke("agg_controlla")}catch(e){if(manual)uiAlert("Serve la connessione a internet per controllare se c'è una versione nuova.\n\n"+String(e).slice(0,200),{title:"⚠ Controllo degli aggiornamenti non riuscito"});return}
  try{uiPrefSet("appUpdLast",new Date().toISOString().slice(0,10))}catch(e){}
  if(!u){if(manual)uiAlert(`Antro del Master è aggiornato: versione ${APP_VER}.`,{title:"✅ Nessun aggiornamento"});return}
  const r=await uiDialog({title:"⬆ Aggiornamento disponibile",
    text:`È disponibile Antro del Master ${u.version} (ora hai la ${u.attuale}).${u.notes?"\n\n"+u.notes.slice(0,600):""}\n\nL'aggiornamento si scarica e si installa da solo, poi l'app si riavvia. I dati restano.`,
    buttons:[{label:"Più tardi",value:null,cancel:true},{label:"Aggiorna ora",value:"go",primary:true,kind:"gold"}]});
  if(!r.value)return;
  /* prima di chiudere: le ultime modifiche nella cartella dei dati */
  try{if(APP_DIR&&typeof appSync==="function"){clearTimeout(APP_T);APP_T=null;await appSync()}}catch(e){}
  uiNote("⬇ Download e installazione dell'aggiornamento… l'app si riavvierà da sola",60000);
  try{await appInvoke("agg_installa")}catch(e){uiAlert(String(e).slice(0,300)+"\n\nPuoi scaricare l'installer dalla pagina Releases del progetto su GitHub.",{title:"⚠ Aggiornamento non riuscito"})}}
function appUpdMenu(){const m=document.querySelector("#snData .hmenu-list");if(!m||!IN_APP)return;let b=document.getElementById("snAppUpd");
  if(!b){b=document.createElement("div");b.id="snAppUpd";const dir=document.getElementById("snAppDir");m.insertBefore(b,dir?dir.nextSibling:m.firstChild)}
  b.innerHTML=`<button class="mi-it" role="menuitem" onclick="appUpdCheck(true)">⟳ Controlla aggiornamenti${APP_VER?" (versione "+uiEsc(APP_VER)+")":""}</button><div class="mi-sep"></div>`}
async function appUpdInit(){if(!IN_APP||!window.__TAURI_INTERNALS__.invoke)return;
  try{APP_VER=await appInvoke("agg_versione")}catch(e){}appUpdMenu();
  /* solo la finestra principale (non vista giocatori o iniziativa) e una volta al giorno */
  if(window.opener)return;
  if(uiPrefGet("appUpdLast","")===new Date().toISOString().slice(0,10))return;
  setTimeout(()=>appUpdCheck(false),4000)}
if(IN_APP){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",appUpdInit);else setTimeout(appUpdInit,0)}
