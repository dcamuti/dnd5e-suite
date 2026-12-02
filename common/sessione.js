/* ================= SESSIONE IN CORSO (codice comune) =================
   Dal Diario, «Inizia la sessione» crea la voce della serata e accende l'annotazione; «Chiudi la sessione» propone un
   riepilogo da rivedere. Nel frattempo le pagine annotano qui (storage «sessLog», legato alla campagna):
   mappe aperte, combattimenti conclusi con i PE, tiri memorabili (20 e 1 naturali) dai telefoni e dal master.
   Le novità del Diario (NPC, luoghi, agganci aggiunti o risolti) si ricavano alla chiusura confrontando con l'inizio.
   sessLog = {live:{id, start, snap:{npcs:[id], places:[id], hooks:{id:done}}}, log:[{t, k:"map"|"combat"|"roll", txt}]} */
function sessGet(){const s=dbGet("sessLog",null);return s&&s.live&&s.live.id?s:null}
function sessNote(k,txt){const s=sessGet();if(!s||!["map","combat","roll"].includes(k))return;s.log=Array.isArray(s.log)?s.log:[];txt=String(txt||"").slice(0,300);if(!txt)return;
  const last=s.log[s.log.length-1];if(last&&last.k===k&&last.txt===txt)return;
  s.log.push({t:Date.now(),k,txt});if(s.log.length>400)s.log=s.log.slice(-400);dbSet("sessLog",s)}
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
  if(out.length===1)out.push("Nessun evento annotato.");
  return out.join("\n")}
