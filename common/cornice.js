/* ================= CORNICE: BARRA GLOBALE E FOGLIO «ALTRO» (uguale in tutti i tool) =================
   La barra (common/barra.html) ha il nome della suite, la campagna con il suo profilo, gli strumenti, la ricerca e il menu Dati.
   Sul telefono diventa una barra in basso con quattro strumenti e «Altro», che apre un foglio con gli altri. */
function gbCamp(){const n=document.getElementById("gbCampName"),p=document.getElementById("gbCampProf");if(!n)return;
  const c=typeof campCur==="function"?campCur():null;n.textContent=c?c.name:"La mia campagna";
  if(p&&typeof profGet==="function"){const f=profGet();p.textContent=profLabel("tono",f.tono)+", "+profLabel("magia",f.magia).toLowerCase()}}
function gbMore(force){const sh=document.getElementById("gbSheet"),b=document.getElementById("gbMoreBtn");if(!sh)return;
  const open=force!=null?force:sh.hidden;sh.hidden=!open;if(b)b.setAttribute("aria-expanded",String(open));document.body.classList.toggle("gb-sheet-open",open);
  if(open){const f=sh.querySelector("a");if(f)f.focus()}}
(function(){const sh=document.getElementById("gbSheet");if(!sh)return;
  sh.addEventListener("click",e=>{if(e.target===sh)gbMore(false)});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!sh.hidden){gbMore(false);const b=document.getElementById("gbMoreBtn");if(b)b.focus()}});
  /* su NPC, Mondo ed Enigmi è «Altro» a essere evidenziato nella barra in basso */
  if(document.querySelector(".gbar .gb-tools a.on.gb-sec")){const b=document.getElementById("gbMoreBtn");if(b)b.classList.add("on")}
  /* sul telefono campagna, ricerca e Dati passano nel foglio «Altro»; sullo schermo grande tornano nella barra */
  const row=document.createElement("div");row.className="gb-sheet-row";
  const h=document.createElement("h2");h.className="gb-h";h.textContent="Campagna e dati";
  const box=sh.querySelector(".gb-sheet-box"),home=box.querySelector(".gb-home");box.insertBefore(h,home);box.insertBefore(row,home);
  const mq=window.matchMedia("(max-width:760px)");
  const place=()=>{const bar=document.querySelector(".gbar"),tools=bar&&bar.querySelector(".sn-tools"),logo=bar&&bar.querySelector(".gb-logo");if(!bar)return;
    const camp=document.getElementById("snCampM"),plan=document.getElementById("snPlan"),srch=document.getElementById("snSearch"),data=document.getElementById("snData");
    if(mq.matches){[camp,plan,srch,data].forEach(n=>{if(n&&n.parentNode!==row)row.appendChild(n)})}
    else{if(camp&&logo)logo.after(camp);if(plan)bar.appendChild(plan);if(srch)bar.appendChild(srch);if(data)bar.appendChild(data);gbMore(false)}};
  place();if(mq.addEventListener)mq.addEventListener("change",place);else if(mq.addListener)mq.addListener(place);
  gbCamp();
  window.addEventListener("storage",e=>{if(e.key===STORE.profile||e.key===STORE.camps)gbCamp()})})();
/* descrizioni dei pannelli: una riga, con ⓘ per leggerle intere (il pulsante compare solo se il testo non ci sta) */
(function(){const ro=window.ResizeObserver?new ResizeObserver(es=>es.forEach(e=>hintCheck(e.target))):null;
  function hintCheck(el){const b=el.querySelector(":scope>.hint-more");if(!b||el.classList.contains("open"))return;b.hidden=el.scrollHeight<=el.clientHeight+2}
  function hintSet(el){if(el.dataset.hint||el.closest("#printSheet,.no-ico"))return;el.dataset.hint="1";el.classList.add("clamp");
    const b=document.createElement("button");b.type="button";b.className="hint-more";b.textContent="ⓘ";b.setAttribute("aria-label","Leggi tutta la descrizione");b.setAttribute("aria-expanded","false");b.hidden=true;
    b.onclick=()=>{const o=el.classList.toggle("open");b.setAttribute("aria-expanded",String(o));b.setAttribute("aria-label",o?"Riduci la descrizione":"Leggi tutta la descrizione")};
    el.insertBefore(b,el.firstChild);if(ro)ro.observe(el);else b.hidden=false}
  const all=r=>{if(r.nodeType!==1)return;if(r.matches(".panel .hint"))hintSet(r);r.querySelectorAll(".panel .hint").forEach(hintSet)};
  all(document.body);new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(all))).observe(document.body,{childList:true,subtree:true})})();
