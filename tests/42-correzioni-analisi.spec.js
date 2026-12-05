// Correzioni dall'analisi della suite: turni del tracker, PF delle varianti, moltiplicatore XP, enigmi aperti dall'archivio, Diario.
const { test, expect, open } = require("./helpers");

test("tracker: il turno segue il combattente (caduto, tolto, riordino); varianti, moltiplicatore e TS contro morte", async ({ page }) => {
  await open(page, "encounters");
  const r = await page.evaluate(() => {
    localStorage.clear();
    const gi = MONSTERS.findIndex(m => m.n === "Goblin"), out = {};
    TRK = { list: [], turn: -1, round: 0, fx: [] };
    addToTrk(gi, 0); addToTrk(gi, 0); addToTrk(gi, 0);
    out.names = TRK.list.map(u => u.name);
    TRK.list.forEach((u, i) => { u.init = 20 - i; u.hp = 7; });
    nextTurn(); nextTurn();
    TRK.list[1].hp = 0; nextTurn(); out.afterDead = [TRK.turn, TRK.round];        // chi aveva il turno è caduto: tocca al successivo, stesso round
    TRK.list.forEach(u => u.hp = 7); TRK.turn = 1; rmU(TRK.list[0].id); out.afterRm = TRK.turn;   // tolto uno prima: il turno resta a chi l'aveva
    addToTrk(gi, 0); out.readd = TRK.list.map(u => u.name);          // un nome libero, mai un doppione
    TRK.list[2].init = 30; const act = TRK.list[TRK.turn].id; sortInit(); out.sortKeeps = TRK.list[TRK.turn].id === act;
    let a = 0, b = 0; for (let k = 0; k < 300; k++) { a += hpFromDice(MONSTERS[gi], 0); b += hpFromDice(variantOf(MONSTERS[gi], 1), 1); }
    out.ratio = b / a;
    $("pMix").value = ""; $("pNum").value = "2"; out.small = [encMult(1), encMult(15)]; $("pNum").value = "6"; out.big = encMult(1);
    TRK.list.push({ id: "pcx", name: "Aria", pc: true, hp: 0, hpMax: 20, dsS: 0, dsF: 0, cond: ["Conc."] }); dmg("pcx", -5);
    const p = TRK.list.find(u => u.id === "pcx"); out.ds = p.dsF; out.cond = p.cond;
    return out;
  });
  expect(r.names).toEqual(["Goblin", "Goblin 2", "Goblin 3"]);
  expect(r.afterDead).toEqual([2, 1]);
  expect(r.afterRm).toBe(0);
  expect(new Set(r.readd).size).toBe(r.readd.length);
  expect(r.sortKeeps).toBe(true);
  expect(r.ratio).toBeGreaterThan(1.3);
  expect(r.small).toEqual([1.5, 5]);
  expect(r.big).toBe(0.5);
  expect(r.ds).toBe(1);
  expect(r.cond).toEqual([]);
});

test("enigmi: aperto dall'archivio si modifica quello giusto; «Al Diario» non duplica; import senza doppioni", async ({ page }) => {
  await open(page, "puzzles");
  const r = await page.evaluate(async () => {
    localStorage.clear();
    const pz = { id: "pz_t1", name: "Sfinge", tipo: "Indovinello", player: '<div class="scroll-out"><h3>Sfinge</h3><div class="body">Chi cammina?</div></div>', dm: '<div class="dm-box">Uomo</div>' };
    dbSet("puzzles", [pz]);
    const el = [...document.querySelectorAll('[id$="Out"]')].find(e => e.offsetParent);
    el.innerHTML = '<div class="scroll-out"><h3>Vecchio cifrario</h3></div>';
    loadPz("pz_t1"); await new Promise(r => setTimeout(r, 50));
    pzEdit(true); pzEdit(false, true);
    const out = { titolo: CUR.titolo, id: CUR.id };
    out.clean = pzClean('<a href="java&#9;script:alert(1)">x</a><svg><animate attributeName="href" values="javascript:1"/></svg>');
    pzToDiary(); pzToDiary(); out.diary = dbGet("diary", {}).sessions[0].text.split("🔐").length - 1;   // una sola nota, anche dopo due clic
    return out;
  });
  expect(r).toMatchObject({ titolo: "Sfinge", id: "pz_t1", clean: "<a>x</a><svg></svg>", diary: 1 });
  await page.evaluate(() => { document.getElementById("showMode").style.display = "none"; });
  const file = JSON.stringify({ type: "dnd5e_puzzles", data: [{ id: "pz_t1", name: "Doppione", tipo: "x" }, { id: "pz_t2", name: "Nuovo", tipo: "x" }] });
  await page.evaluate(f => new Promise(res => { const dt = new DataTransfer(); dt.items.add(new File([f], "e.json")); const i = document.createElement("input"); i.type = "file"; i.files = dt.files; impPz(i); setTimeout(res, 300); }), file);
  expect(await page.evaluate(() => pzAll().map(p => p.id).sort())).toEqual(["pz_t1", "pz_t2"]);
});

test("diario: i dati importati o vecchi vengono messi in forma; il testo con < e > resta", async ({ page }) => {
  await open(page, "journal");
  const r = await page.evaluate(() => {
    const a = diaNorm([1, 2]), b = diaNorm({ sessions: [null, 5, { id: "s1", title: "ok" }], npcs: "x", xp: { total: 3 } });
    return { keys: Object.keys(a).sort().join(), sess: b.sessions.length, npcs: Array.isArray(b.npcs), log: Array.isArray(b.xp.log), s: cleanStr("HP > 10, A->B, <3") };
  });
  expect(r).toEqual({ keys: "hooks,npcs,places,sessions,xp", sess: 1, npcs: true, log: true, s: "HP > 10, A->B, <3" });
});

test("mappe: con «Tieni la TV su questa mappa» le altre mappe aperte non arrivano alla vista giocatori", async ({ page }) => {
  await open(page, "maps");
  const r = await page.evaluate(async () => {
    localStorage.clear(); const got = [], ch = new BroadcastChannel(PVCH.name), w = ms => new Promise(r => setTimeout(r, ms));
    ch.onmessage = e => { if (e.data && e.data.t === "map") got.push(e.data.map.name); };
    const A = blankMap("Mappa A", 10, 8); openMap(A); saveNow(); const B = blankMap("Mappa B", 10, 8);
    openMap(A); setTvLock(true); await w(150); got.length = 0;
    openMap(B); saveNow(); saveSoon(); await w(500);
    const locked = got.slice(); ch.postMessage({ t: "hello" }); await w(200);
    const hello = got.slice(-1)[0], info = $("tvLockInfo").textContent;
    got.length = 0; setTvLock(true); setTvLock(false); await w(200);
    ch.close(); return { locked, hello, info, after: got.slice(-1)[0] };
  });
  expect(r.locked).toEqual([]);
  expect(r.hello).toBe("Mappa A");
  expect(r.info).toContain("Mappa A");
  expect(r.after).toBe("Mappa B");
});

test("diario: la seconda milestone chiede conferma, toglierla la annulla; lo stesso testo non si ripete nella sessione", async ({ page }) => {
  await open(page, "journal");
  const r = await page.evaluate(async () => {
    localStorage.clear(); const out = {};
    DIA.xp = { total: 0, log: [], mode: "milestone", pcs: { "n:bran": { name: "Bran", xp: 900 } } }; XPSEL.clear(); XPSEL.add("n:bran"); renderXp();
    await giveMilestone(); out.first = DIA.xp.pcs["n:bran"].ms;               // 900 XP: livello 3, la milestone porta al 4
    const c = window.uiConfirm; window.uiConfirm = async () => { out.asked = true; return false; };
    await giveMilestone(); out.second = DIA.xp.pcs["n:bran"].ms; window.uiConfirm = c;
    delXp(DIA.xp.log[0].id); out.undone = DIA.xp.pcs["n:bran"].ms ?? null;
    const D = { sessions: [{ id: "s1", text: "" }], npcs: [], places: [], hooks: [] };
    out.apply = [diaryApply(D, "session", "Viaggio: G1 sole"), diaryApply(D, "session", "Viaggio: G1 sole")];
    return out;
  });
  expect(r).toEqual({ first: 4, asked: true, second: 4, undone: null, apply: ["added", "skipped"] });
});
