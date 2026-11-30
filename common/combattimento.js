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
/*#endif*/
