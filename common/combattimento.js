/*#if characters,encounters*/
/* ---- profilo di combattimento: parti comuni a Schede PG (PG) e Incontri (mostri, simulatore) ---- */
const CB_VERSION=1;
/* Tipi di danno: chiavi inglesi brevi; DMG_IT li traduce per la visualizzazione */
const DMG_IT={acid:"acido",bludgeoning:"contundente",cold:"freddo",fire:"fuoco",force:"forza",lightning:"fulmine",necrotic:"necrotico",
  piercing:"perforante",poison:"veleno",psychic:"psichico",radiant:"radioso",slashing:"tagliente",thunder:"tuono"};
/* da testo italiano alla chiave: basta l'inizio della parola ("perf.", "contundenti", "da fuoco", "necrotici") */
function dmgTypeOf(txt){const t=String(txt||"").toLowerCase().trim().replace(/^da\s+/,"");if(!t)return"";
  if(DMG_IT[t])return t;
  const pre={acid:"acid",cont:"bludgeoning",fredd:"cold",fuoc:"fire",forz:"force",fulm:"lightning",necro:"necrotic",perf:"piercing",
    vele:"poison",psich:"psychic",radi:"radiant",tagl:"slashing",tuon:"thunder"};
  for(const k in pre)if(t.startsWith(k))return pre[k];
  return""}
/* numero di bersagli stimato per le aree dei PG (il simulatore lo può cambiare) */
const AREA_N={pair:2,burst5:2,cone15:2,cube15:2,sphere10:2,cyl10:2,line30:2,sphere20:3,cube20:3,cyl20:3,line100:3,cone60:4,cube30:4};
/* Incantesimi modellati. k: atk (attacco con incantesimo, r: "m" mischia / "r" distanza) | save | auto (colpisce sempre) | heal | wpn (trucchetto con arma)
   d: dadi · t: tipo · cant: scala come trucchetto (×1/×2/×3/×4 ai livelli 1/5/11/17) · beams: raggi in più ai livelli dei trucchetti
   s: TS · h: metà se riesce · a: area (vedi AREA_N) · up: dadi in più per livello di slot · n: ripetizioni (dardi, raggi) · upN: ripetizioni per slot
   mod: aggiunge il modificatore da incantatore · x: danni aggiuntivi [dadi, tipo] · cost: bonus | reaction (altrimenti azione)
   Approssimazioni volute (scritte qui per non dimenticarle): Rintocco dei Morti usa sempre 1d8; Coltello di Ghiaccio somma l'esplosione al colpo;
   Freccia Acida somma i danni del turno dopo; Lama di Fiamme Verdi ignora il secondo bersaglio; Lama Tonante ignora i danni se il bersaglio si muove. */
const SPELL_COMBAT={
"Acid Splash":{k:"save",s:"dex",d:"1d6",t:"acid",cant:1,a:"pair"},
"Chill Touch":{k:"atk",r:"r",d:"1d8",t:"necrotic",cant:1},
"Eldritch Blast":{k:"atk",r:"r",d:"1d10",t:"force",beams:1},
"Fire Bolt":{k:"atk",r:"r",d:"1d10",t:"fire",cant:1},
"Frostbite":{k:"save",s:"con",d:"1d6",t:"cold",cant:1},
"Infestation":{k:"save",s:"con",d:"1d6",t:"poison",cant:1},
"Lightning Lure":{k:"save",s:"str",d:"1d8",t:"lightning",cant:1},
"Mind Sliver":{k:"save",s:"int",d:"1d6",t:"psychic",cant:1},
"Poison Spray":{k:"save",s:"con",d:"1d12",t:"poison",cant:1},
"Primal Savagery":{k:"atk",r:"m",d:"1d10",t:"acid",cant:1},
"Produce Flame":{k:"atk",r:"r",d:"1d8",t:"fire",cant:1},
"Ray of Frost":{k:"atk",r:"r",d:"1d8",t:"cold",cant:1},
"Sacred Flame":{k:"save",s:"dex",d:"1d8",t:"radiant",cant:1},
"Shocking Grasp":{k:"atk",r:"m",d:"1d8",t:"lightning",cant:1},
"Sword Burst":{k:"save",s:"dex",d:"1d6",t:"force",cant:1,a:"burst5"},
"Thorn Whip":{k:"atk",r:"m",d:"1d6",t:"piercing",cant:1},
"Toll the Dead":{k:"save",s:"wis",d:"1d8",t:"necrotic",cant:1},
"Vicious Mockery":{k:"save",s:"wis",d:"1d4",t:"psychic",cant:1},
"Word of Radiance":{k:"save",s:"con",d:"1d6",t:"radiant",cant:1,a:"burst5"},
"Booming Blade":{k:"wpn",t:"thunder",xcant:1},
"Green-Flame Blade":{k:"wpn",t:"fire",xcant:1},
"Burning Hands":{k:"save",s:"dex",d:"3d6",t:"fire",h:1,a:"cone15",up:"1d6"},
"Catapult":{k:"save",s:"dex",d:"3d8",t:"bludgeoning",up:"1d8"},
"Chaos Bolt":{k:"atk",r:"r",d:"2d8",t:"fire",x:["1d6","fire"],up:"1d6"},
"Chromatic Orb":{k:"atk",r:"r",d:"3d8",t:"fire",up:"1d8"},
"Cure Wounds":{k:"heal",d:"1d8",mod:1,up:"1d8"},
"Dissonant Whispers":{k:"save",s:"wis",d:"3d6",t:"psychic",h:1,up:"1d6"},
"Guiding Bolt":{k:"atk",r:"r",d:"4d6",t:"radiant",up:"1d6",cond:"guided"},
"Healing Word":{k:"heal",d:"1d4",mod:1,up:"1d4",cost:"bonus"},
"Hellish Rebuke":{k:"save",s:"dex",d:"2d10",t:"fire",h:1,up:"1d10",cost:"reaction"},
"Ice Knife":{k:"atk",r:"r",d:"1d10",t:"piercing",x:["2d6","cold"],up:"1d6"},
"Inflict Wounds":{k:"atk",r:"m",d:"3d10",t:"necrotic",up:"1d10"},
"Magic Missile":{k:"auto",d:"1d4",b:1,t:"force",n:3,upN:1},
"Thunderwave":{k:"save",s:"con",d:"2d8",t:"thunder",h:1,a:"cube15",up:"1d8"},
"Aganazzar's Scorcher":{k:"save",s:"dex",d:"3d8",t:"fire",h:1,a:"line30",up:"1d8"},
"Melf's Acid Arrow":{k:"atk",r:"r",d:"4d4",t:"acid",x:["2d4","acid"],up:"1d4"},
"Scorching Ray":{k:"atk",r:"r",d:"2d6",t:"fire",n:3,upN:1},
"Shatter":{k:"save",s:"con",d:"3d8",t:"thunder",h:1,a:"sphere10",up:"1d8"},
"Erupting Earth":{k:"save",s:"dex",d:"3d12",t:"bludgeoning",h:1,a:"cube20",up:"1d12"},
"Fireball":{k:"save",s:"dex",d:"8d6",t:"fire",h:1,a:"sphere20",up:"1d6"},
"Lightning Bolt":{k:"save",s:"dex",d:"8d6",t:"lightning",h:1,a:"line100",up:"1d6"},
"Mass Healing Word":{k:"heal",d:"1d4",mod:1,up:"1d4",cost:"bonus",tg:6},
"Blight":{k:"save",s:"con",d:"8d8",t:"necrotic",h:1,up:"1d8"},
"Ice Storm":{k:"save",s:"dex",d:"2d8",t:"bludgeoning",x:["4d6","cold"],h:1,a:"cyl20",up:"1d8"},
"Cone of Cold":{k:"save",s:"con",d:"8d8",t:"cold",h:1,a:"cone60",up:"1d8"},
"Flame Strike":{k:"save",s:"dex",d:"4d6",t:"fire",x:["4d6","radiant"],h:1,a:"cyl10",up:"1d6"},
"Mass Cure Wounds":{k:"heal",d:"3d8",mod:1,up:"1d8",tg:6},
"Sapping Sting":{k:"save",s:"con",d:"1d6",t:"necrotic",cant:1},
"Magnify Gravity":{k:"save",s:"con",d:"2d8",t:"force",h:1,a:"sphere10",up:"1d8"},
"Wither and Bloom":{k:"save",s:"con",d:"2d6",t:"necrotic",h:1,a:"sphere10",up:"1d6"},
"Pulse Wave":{k:"save",s:"con",d:"6d6",t:"force",h:1,a:"cube20",up:"1d6"},
"Gravity Sinkhole":{k:"save",s:"con",d:"5d10",t:"force",h:1,a:"sphere20",up:"1d10"},
"Gravity Fissure":{k:"save",s:"con",d:"8d8",t:"force",h:1,a:"line100",up:"1d8"},
/* concentrazione e controllo. conc: richiede concentrazione · cond/cdur: condizione inflitta e durata (save = TS a fine turno,
   escape = prova di Forza contro la CD a inizio turno, conc = finché dura la concentrazione) · tg/upTg: bersagli e bersagli per slot
   only: solo umanoidi · buff: su alleati · aura: danni a inizio turno dei nemici nell'area · sets/follow: dopo il lancio,
   un'azione dei turni successivi (follow.cost) finché dura l'effetto */
"Bless":{k:"buff",cond:"blessed",tg:3,upTg:1,conc:1},
"Bane":{k:"save",s:"cha",cond:"baned",cdur:"conc",tg:3,upTg:1,conc:1},
"Hold Person":{k:"save",s:"wis",cond:"paralyzed",cdur:"save",tg:1,upTg:1,conc:1,only:"humanoid"},
"Hold Monster":{k:"save",s:"wis",cond:"paralyzed",cdur:"save",tg:1,upTg:1,conc:1},
"Web":{k:"save",s:"dex",cond:"restrained",cdur:"escape",a:"cube20",conc:1},
"Entangle":{k:"save",s:"str",cond:"restrained",cdur:"escape",a:"cube20",conc:1},
"Faerie Fire":{k:"save",s:"dex",cond:"outlined",cdur:"conc",a:"cube20",conc:1},
"Hypnotic Pattern":{k:"save",s:"wis",cond:"incapacitated",cdur:"conc",a:"cube30",conc:1},
"Tasha's Hideous Laughter":{k:"save",s:"wis",cond:"incapacitated",cdur:"save",tg:1,conc:1},
"Blindness/Deafness":{k:"save",s:"con",cond:"blinded",cdur:"save",tg:1,upTg:1},
"Spirit Guardians":{k:"aura",s:"wis",d:"3d8",t:"radiant",h:1,tg:3,up:"1d8",conc:1},
"Moonbeam":{k:"aura",s:"con",d:"2d10",t:"radiant",h:1,tg:1,up:"1d10",conc:1},
"Spiritual Weapon":{k:"atk",r:"m",d:"1d8",mod:1,t:"force",cost:"bonus",sets:"sweapon",follow:{cost:"bonus"}},
"Flaming Sphere":{k:"save",s:"dex",d:"2d6",t:"fire",h:1,up:"1d6",conc:1,sets:"fsphere",follow:{cost:"bonus"}},
"Call Lightning":{k:"save",s:"dex",d:"3d10",t:"lightning",h:1,up:"1d10",conc:1,sets:"clight",follow:{cost:"action"}},
"Heat Metal":{k:"auto",d:"2d8",t:"fire",up:"1d8",conc:1,sets:"hmetal",follow:{cost:"bonus"}},
/* livelli alti (anche per gli incantatori del bestiario). hpCap: effetto solo se il bersaglio ha al massimo quei PF */
"Phantasmal Killer":{k:"save",s:"wis",d:"4d10",t:"psychic",cond:"frightened",cdur:"save",tg:1,up:"1d10",conc:1},
"Cloudkill":{k:"aura",s:"con",d:"5d8",t:"poison",h:1,tg:3,up:"1d8",conc:1},
"Insect Plague":{k:"aura",s:"con",d:"4d10",t:"piercing",h:1,tg:3,up:"1d10",conc:1},
"Wall of Fire":{k:"aura",s:"dex",d:"5d8",t:"fire",h:1,tg:3,up:"1d8",conc:1},
"Destructive Wave":{k:"save",s:"con",d:"5d10",t:"thunder",x:["5d10","radiant"],h:1,a:"cone60",cond:"prone",cdur:"stand"},
"Blade Barrier":{k:"aura",s:"dex",d:"6d10",t:"slashing",h:1,tg:3,conc:1},
"Harm":{k:"save",s:"con",d:"14d6",t:"necrotic",h:1},
"Disintegrate":{k:"save",s:"dex",d:"10d6",b:40,t:"force",up:"3d6"},
"Chain Lightning":{k:"save",s:"dex",d:"10d8",t:"lightning",h:1,tg:4},
"Circle of Death":{k:"save",s:"con",d:"8d6",t:"necrotic",h:1,a:"cone60",up:"2d6"},
"Sunbeam":{k:"save",s:"con",d:"6d8",t:"radiant",h:1,a:"line100",cond:"blinded",cdur:"turn",conc:1},
"Finger of Death":{k:"save",s:"con",d:"7d8",b:30,t:"necrotic",h:1},
"Fear":{k:"save",s:"wis",cond:"frightened",cdur:"save",a:"cube30",conc:1},
"Power Word Stun":{k:"auto",cond:"stunned",cdur:"save",cs:"con",hpCap:150},
"Power Word Kill":{k:"auto",cond:"killed",hpCap:100},
"Meteor Swarm":{k:"save",s:"dex",d:"20d6",t:"fire",x:["20d6","bludgeoning"],h:1,a:"cone60"},
/* charme e dominazione (cx: altre proprietà della condizione) · day = dura tutto il combattimento ·
   dmgSave = nuovo TS quando subisce danni · harmEnds = finisce se chi l'ha ammaliato o un suo alleato gli fa del male */
"Charm Person":{k:"save",s:"wis",cond:"charmed",cdur:"day",tg:1,upTg:1,only:"humanoid",cx:{harmEnds:1}},
"Charm Monster":{k:"save",s:"wis",cond:"charmed",cdur:"day",tg:1,upTg:1,cx:{harmEnds:1}},
"Dominate Beast":{k:"save",s:"wis",cond:"dominated",cdur:"day",tg:1,conc:1,only:"beast",cx:{dmgSave:1}},
"Dominate Person":{k:"save",s:"wis",cond:"dominated",cdur:"day",tg:1,conc:1,only:"humanoid",cx:{dmgSave:1}},
"Dominate Monster":{k:"save",s:"wis",cond:"dominated",cdur:"day",tg:1,conc:1,cx:{dmgSave:1}}};
/* nomi italiani ufficiali degli incantesimi simulati, per gli Incontri (le Schede PG hanno la tabella completa) */
const SPELL_IT={"Acid Splash":"Spruzzo Acido","Chill Touch":"Tocco Gelido","Eldritch Blast":"Deflagrazione Occulta","Fire Bolt":"Dardo di Fuoco","Frostbite":"Morso del Gelo","Infestation":"Infestazione","Lightning Lure":"Frusta Folgorante","Mind Sliver":"Scheggia Mentale","Poison Spray":"Spruzzo Velenoso","Primal Savagery":"Ferocia Primordiale","Produce Flame":"Produrre Fiamma","Ray of Frost":"Raggio di Gelo","Sacred Flame":"Fiamma Sacra","Shocking Grasp":"Presa Folgorante","Sword Burst":"Esplosione di Spade","Thorn Whip":"Frusta di Spine","Toll the Dead":"Rintocco Funebre","Vicious Mockery":"Beffa Crudele","Word of Radiance":"Parola Radiosa","Booming Blade":"Lama Tonante","Green-Flame Blade":"Lama di Fiamme Verdi","Burning Hands":"Mani Brucianti","Catapult":"Catapulta","Chaos Bolt":"Dardo del Caos","Chromatic Orb":"Sfera Cromatica","Cure Wounds":"Cura Ferite","Dissonant Whispers":"Sussurri Dissonanti","Guiding Bolt":"Dardo Guidato","Healing Word":"Parola Guaritrice","Hellish Rebuke":"Rappresaglia Infernale","Ice Knife":"Coltello di Ghiaccio","Inflict Wounds":"Infliggi Ferite","Magic Missile":"Dardo Incantato","Thunderwave":"Onda di Tuono","Aganazzar's Scorcher":"Fiammata di Aganazzar","Melf's Acid Arrow":"Freccia Acida di Melf","Scorching Ray":"Raggio Rovente","Shatter":"Frantumare","Erupting Earth":"Terra Eruttante","Fireball":"Palla di Fuoco","Lightning Bolt":"Fulmine","Mass Healing Word":"Parola Guaritrice di Massa","Blight":"Avvizzire","Ice Storm":"Tempesta di Ghiaccio","Cone of Cold":"Cono di Freddo","Flame Strike":"Colonna di Fuoco","Mass Cure Wounds":"Cura Ferite di Massa","Sapping Sting":"Puntura Prosciugante","Magnify Gravity":"Gravità Amplificata","Wither and Bloom":"Avvizzire e Fiorire","Pulse Wave":"Onda d'Urto","Gravity Sinkhole":"Voragine Gravitazionale","Gravity Fissure":"Fenditura Gravitazionale","Bless":"Benedizione","Bane":"Anatema","Hold Person":"Blocca Persone","Hold Monster":"Blocca Mostri","Web":"Ragnatela","Entangle":"Intralciare","Faerie Fire":"Fuoco Fatato","Hypnotic Pattern":"Schema Ipnotico","Tasha's Hideous Laughter":"Risata Incontenibile di Tasha","Blindness/Deafness":"Cecità/Sordità","Spirit Guardians":"Spiriti Guardiani","Moonbeam":"Raggio di Luna","Spiritual Weapon":"Arma Spirituale","Flaming Sphere":"Sfera Infuocata","Call Lightning":"Invocare il Fulmine","Heat Metal":"Metallo Rovente","Phantasmal Killer":"Assassino Fantasmatico","Cloudkill":"Nube Mortale","Insect Plague":"Piaga degli Insetti","Wall of Fire":"Muro di Fuoco","Destructive Wave":"Onda Distruttiva","Blade Barrier":"Barriera di Lame","Harm":"Danneggiare","Disintegrate":"Disintegrazione","Chain Lightning":"Fulmine Concatenato","Circle of Death":"Cerchio di Morte","Sunbeam":"Raggio di Sole","Finger of Death":"Dito della Morte","Fear":"Paura","Power Word Stun":"Parola del Potere Stordire","Power Word Kill":"Parola del Potere Uccidere","Meteor Swarm":"Sciame di Meteore","Charm Person":"Charme su Persone","Charm Monster":"Charme su Mostri","Dominate Beast":"Dominare Bestie","Dominate Person":"Dominare Persone","Dominate Monster":"Dominare Mostri"};
/* azione di combattimento da una voce di SPELL_COMBAT: base = livello dell'incantesimo, cast = livello dello slot usato,
   info = {atk, dc, mod} dell'incantatore, lv = livello del personaggio o dell'incantatore (scala dei trucchetti).
   Restano da aggiungere id, nome e uso degli slot (li aggiunge chi la chiama) */
function spellAction(S,base,cast,info,lv){if(!S||S.k==="wpn")return null;
  const extra=Math.max(0,cast-base),tier=lv>=17?4:lv>=11?3:lv>=5?2:1;
  const a={from:"spell",cost:S.cost||"action",kind:"",dmg:[],repeat:1,splv:cast};
  let d=S.d||"";if(S.cant){const m=/^(\d+)d(\d+)$/.exec(d);if(m)d=`${+m[1]*tier}d${m[2]}`}
  if(S.up&&extra){const u=/^(\d+)d(\d+)$/.exec(S.up),m=/^(\d+)d(\d+)$/.exec(d);
    if(u&&m&&u[2]===m[2])d=`${+m[1]+extra*u[1]}d${m[2]}`;else for(let i=0;i<extra;i++)a.dmg.push({d:S.up,b:0,t:S.t||""})}
  if(d||S.b||S.mod)a.dmg.unshift({d,b:(S.b||0)+(S.mod?info.mod:0),t:S.t||""});
  if(S.x)a.dmg.push({d:S.x[0],b:0,t:S.x[1]});
  a.repeat=(S.n||1)+(S.upN?S.upN*extra:0);
  if(S.beams)a.repeat=tier;
  if(S.k==="atk"){a.kind="attack";a.toHit=info.atk;a.range=S.r==="m"?"melee":"ranged"}
  else if(S.k==="save"){a.kind="save";a.save=S.s;a.dc=info.dc;a.half=!!S.h}
  else if(S.k==="auto")a.kind="auto";
  else if(S.k==="heal"){a.kind="heal";a.targets=S.tg||1}
  else if(S.k==="buff"){a.kind="buff";a.targets=S.tg||1}
  else if(S.k==="aura"){a.kind="aura";a.save=S.s;a.dc=info.dc;a.half=!!S.h;a.targets=S.tg||1}
  if(S.k==="save"&&S.tg)a.targets=S.tg;
  if(S.upTg&&extra)a.targets=(a.targets||1)+S.upTg*extra;
  if(S.a){a.area=S.a;a.targets=AREA_N[S.a]||2}
  if(S.cond)a.conds=[Object.assign({c:S.cond,dur:S.cdur||"turn"},S.cdur==="escape"?{escape:info.dc}:{},S.only?{only:S.only}:{},
    S.cs?{save:{ab:S.cs,dc:info.dc},noInit:1}:{},S.hpCap?{hpCap:S.hpCap}:{},S.cx||{})];
  if(S.conc)a.conc=1;
  if(S.sets)a.sets=S.sets;
  return a}
/* l'azione dei turni successivi (Arma Spirituale, Sfera Infuocata…): gratuita, richiede l'effetto attivo */
function spellFollow(a,S){return Object.assign(JSON.parse(JSON.stringify(a)),{id:a.id+":f",name:a.name+" (turni successivi)",cost:S.follow.cost,
  uses:undefined,sets:undefined,conc:undefined,needs:S.sets})}
/*#endif*/
