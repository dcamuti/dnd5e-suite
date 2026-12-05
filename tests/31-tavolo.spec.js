// Il tavolo sui telefoni (solo nell'app): lato master si simulano i comandi di src-tauri/src/tavolo.rs e si controlla cosa
// parte verso ciascun telefono (common/tavolo.js); lato telefono si simula il server con routeWebSocket e si controlla la
// pagina tavolo/index.html con la mappa, l'iniziativa e la scheda (le richieste dai telefoni sono in tests/38).
const { test, expect } = require("./helpers");

/* ---- lato master: server finto ---- */
const FAKE = () => {
  const T = window.__tav = { on: false, keys: {}, cache: {}, imgs: {}, log: [] };
  const stato = () => T.on ? { attivo: true, porta: 7337, ips: ["192.168.1.20", "10.0.0.5"], collegati: { [Object.values(T.keys)[0]]: 1 }, imgs: Object.keys(T.imgs) } : { attivo: false, ips: ["192.168.1.20"] };
  window.__TAURI_INTERNALS__ = { invoke: async (cmd, a) => {
    switch (cmd) {
      case "dati_info": return { cartella: null, prima: false };
      case "agg_versione": return "1.3.0";
      case "agg_controlla": return null;
      case "tavolo_stato": return stato();
      case "tavolo_avvia": T.on = true; T.keys = a.chiavi; return stato();
      case "tavolo_ferma": T.on = false; return null;
      case "tavolo_invia": a.ruoli.forEach(r => { T.log.push([r, a.tipo, a.dati]); if (a.tieni) (T.cache[r] = T.cache[r] || {})[a.tipo] = JSON.parse(a.dati); }); return a.ruoli.length;
      case "tavolo_img": if (a.b64) T.imgs[a.id] = { mime: a.mime, b64: a.b64, ruoli: a.ruoli }; else T.imgs[a.id].ruoli = a.ruoli; return null;
      case "tavolo_img_elimina": a.ids.forEach(i => delete T.imgs[i]); return null;
      case "tavolo_qr": return `<svg data-qr="${a.testo}"></svg>`;
    }
    throw new Error("comando sconosciuto " + cmd);
  } };
};

/* campagna di prova: due PG, una mappa con nebbia (metà sinistra rivelata) e sfondo, un tracker con un mostro nascosto */
async function seed(page) {
  await page.goto("/maps/index.html");
  await page.evaluate(async () => {
    localStorage.clear();
    const cv = document.createElement("canvas"); cv.width = 200; cv.height = 120; const x = cv.getContext("2d"); x.fillStyle = "#ff0000"; x.fillRect(0, 0, 200, 120);
    const blob = await new Promise(r => cv.toBlob(r, "image/png"));
    await assetPut({ id: "bg_prova", name: "Sfondo", kind: "bg", mime: "image/png", w: 200, h: 120, hash: "", size: blob.size, blob, created: "" });
    localStorage.setItem("dnd5e_chars", JSON.stringify([
      { id: "pc_a", name: "Aria", info: "Elfa · Ranger 3", data: { name: "Aria", race: "Elf", cls: "Ranger", backstory: "diario segreto di Aria" }, st: { name: "Aria", hpM: 24, hpC: 20 } },
      { id: "pc_b", name: "Bruno", info: "Nano · Chierico 3", data: { name: "Bruno", race: "Dwarf", cls: "Cleric", backstory: "diario segreto di Bruno" }, st: { name: "Bruno", hpM: 27, hpC: 27 } }]));
    localStorage.setItem("dnd5e_enc_trk", JSON.stringify({ round: 2, turn: 1, fx: [], list: [
      { id: "t1", name: "Aria", pc: true, charId: "pc_a", init: 15, hp: 20, hpMax: 24, cond: ["Prono"] },
      { id: "t2", name: "Orco capo", pc: false, init: 12, hp: 30, hpMax: 30, ac: 13, cond: [] },
      { id: "t3", name: "Assassino", pc: false, init: 20, hp: 40, hpMax: 40, vis: "dm", cond: [] }] }));
    const mk = (name, fog) => { const m = blankMap(name, 10, 6, "room"); m.fog = { on: fog, shown: Array.from({ length: 6 }, () => "1111100000") }; return m; };
    const m = mk("Cripta", true);
    m.objects = [
      { id: "o_pc", type: "token", x: 1, y: 1, size: 1, icon: "visored-helm", label: "Aria", ref: { t: "pc", id: "pc_a" } },
      { id: "o_orc", type: "token", x: 2, y: 3, size: 1, icon: "goblin-head", label: "Orco capo", trk: "t2" },
      { id: "o_gob", type: "token", x: 7, y: 1, size: 1, icon: "goblin-head", label: "Goblin nella nebbia" },
      { id: "o_spy", type: "token", x: 3, y: 3, size: 1, icon: "hood", label: "Spia", vis: "dm" },
      { id: "o_trap", type: "trap", x: 2, y: 2, size: 1, icon: "wolf-trap", label: "Tagliola" },
      { id: "o_note", type: "note", x: 1, y: 4, size: 1, icon: "scroll-unfurled", label: "Nota", note: "segreto del master" },
      { id: "o_door", type: "door", x: 4, y: 2, size: 1, icon: "door", label: "Porta" }];
    m.areas = [{ id: "ar1", shape: "circle", x: 2, y: 2, n: 2, color: "#e05a4a", label: "Fuoco" }, { id: "ar2", shape: "circle", x: 8, y: 2, n: 2, color: "#e05a4a", label: "Nella nebbia" }];
    m.terrain[1] = m.terrain[1].slice(0, 5) + "33333";
    m.notes = "Il drago dorme sotto la cripta"; m.bg = { img: "bg_prova", x: 0, y: 0, wc: 10, op: 1 };
    const m2 = mk("Taverna", false); m2.updated = "2000-01-01T00:00:00.000Z";
    localStorage.setItem("dnd5e_maps", JSON.stringify([normalizeMap(m), normalizeMap(m2)].map(x => (x.updated = x.name === "Taverna" ? "2000-01-01T00:00:00.000Z" : x.updated, x))));
  });
  await page.reload(); await page.waitForTimeout(600);
  await page.evaluate(() => setTool("pv"));
  return page.evaluate(() => ({ cripta: M.id, taverna: mapsAll().find(m => m.name === "Taverna").id }));
}
const T = page => page.evaluate(() => window.__tav);
/* nei poll si legge con ?.: finché il tavolo non ha mandato il dato la lettura dà undefined e il poll riprova
   (un TypeError invece fermerebbe subito il poll e il test fallirebbe a seconda dei tempi) */
async function openTable(page) {
  await page.evaluate(() => tavOpen());
  await page.click('.tav-ov button[data-a="on"]');
  await expect.poll(async () => Object.keys((await T(page)).cache).length, { timeout: 8000 }).toBe(3);
}
const closePanel = page => page.click('.tav-ov button[data-x]');

test.describe("lato master", () => {
  test.beforeEach(async ({ context }) => { await context.addInitScript(FAKE); });

  test("pannello: un QR per PG e uno spettatore, con indirizzo e codice; rigenera cambia il codice", async ({ page }) => {
    await seed(page);
    await expect(page.locator("#tavBtn")).toBeVisible();
    await openTable(page);
    const t = await T(page), tok = Object.fromEntries(Object.entries(t.keys).map(([k, r]) => [r, k]));
    expect(Object.values(t.keys).sort()).toEqual(["pc_a", "pc_b", "spett"]);
    const qr = await page.locator(".tav-qr svg").evaluateAll(l => l.map(x => x.dataset.qr));
    expect(qr).toEqual(["pc_a", "pc_b", "spett"].map(r => "http://192.168.1.20:7337/tavolo/?k=" + encodeURIComponent(tok[r])));
    await expect(page.locator(".tav-card h4")).toHaveText(["Aria", "Bruno", "Spettatore"]);
    await expect(page.locator(".tav-card").first()).toContainText("collegato");
    /* l'altro indirizzo del PC cambia i QR */
    await page.selectOption("#tavIp", "10.0.0.5");
    await expect(page.locator(".tav-qr svg").first()).toHaveAttribute("data-qr", /^http:\/\/10\.0\.0\.5:7337\/tavolo\/\?k=/);
    /* i codici restano tra una sessione e l'altra (sono nei dati della campagna) */
    expect((await page.evaluate(() => tavCfg())).tok.pc_a).toBe(tok.pc_a);
    await page.click('.tav-card:nth-child(2) button[data-regen]');
    await expect.poll(async () => (await page.evaluate(() => tavCfg())).tok.pc_b).not.toBe(tok.pc_b);
    await expect.poll(async () => Object.values((await T(page)).keys).sort().join()).toBe("pc_a,pc_b,spett");
    expect(Object.keys((await T(page)).keys)).not.toContain(tok.pc_b);
    expect(Object.keys((await T(page)).keys)).toContain(tok.pc_a);
    /* chiudi il tavolo */
    await page.click('.tav-ov button[data-a="off"]');
    await expect(page.locator('.tav-ov button[data-a="on"]')).toBeVisible();
    expect((await T(page)).on).toBe(false);
    /* i codici non escono con l'esportazione della campagna */
    expect(await page.evaluate(() => CAMP_LOCAL.includes("tavolo") && CAMP_DATA.includes("tavolo"))).toBe(true);
  });

  test("ai telefoni non arriva nulla di riservato: note, elementi nascosti, ciò che sta sotto la nebbia, PF dei mostri, schede altrui", async ({ page }) => {
    const ids = await seed(page);
    await openTable(page);
    const c = (await T(page)).cache;
    const map = c.spett.map.map, json = JSON.stringify(c.spett);
    expect(map.id).toBe(ids.cripta);
    expect(map.objects.map(o => o.id).sort()).toEqual(["o_door", "o_orc", "o_pc"]);
    expect(map.notes).toBe("");
    for (const s of ["segreto del master", "Il drago dorme", "Goblin nella nebbia", "Spia", "Tagliola", "Assassino", "diario segreto"]) expect(json).not.toContain(s);
    /* terreno sotto la nebbia azzerato; aree nascoste via */
    expect(map.terrain[1].slice(5)).toBe("00000");
    expect(map.areas.map(a => a.label)).toEqual(["Fuoco"]);
    expect(map.players.init).toBe(false);
    /* tracker: niente righe nascoste; dei mostri solo «in piedi o no»; turno sulla riga giusta */
    const trk = c.spett.trk.trk;
    expect(trk.list.map(u => u.name)).toEqual(["Aria", "Orco capo"]);
    expect(trk.list[1]).toMatchObject({ hp: 1 }); expect(trk.list[1].hpMax).toBeUndefined(); expect(trk.list[1].ac).toBeUndefined();
    expect(trk.turn).toBe(1); expect(trk.on).toBe(true);
    /* schede: quella completa solo al proprio telefono */
    expect(c.pc_a.chars.chars.find(x => x.id === "pc_a").data.backstory).toBe("diario segreto di Aria");
    expect(JSON.stringify(c.pc_a.chars)).not.toContain("diario segreto di Bruno");
    expect(c.pc_a.meta).toMatchObject({ ruolo: "pc_a", pg: { id: "pc_a", name: "Aria" } });
    expect(c.spett.meta.pg).toBe(null);
    /* sfondo: un'immagine nuova, nera dove c'è nebbia; l'originale non viene mai offerto */
    await expect.poll(async () => (((await T(page)).cache.spett.map.map.bg) || {}).img || "", { timeout: 8000 }).toMatch(/^lanbg_/);
    const t = await T(page), bgId = t.cache.spett.map.map.bg.img;
    expect(t.imgs.bg_prova).toBeUndefined();
    const px = await page.evaluate(async b64 => { const im = new Image(); im.src = "data:image/jpeg;base64," + b64; await im.decode();
      const cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const x = cv.getContext("2d"); x.drawImage(im, 0, 0);
      const p = (a, b) => Array.from(x.getImageData(a, b, 1, 1).data.slice(0, 3)); return { shown: p(50, 60), fog: p(150, 60) }; }, t.imgs[bgId].b64);
    expect(px.shown[0]).toBeGreaterThan(200); expect(px.fog[0]).toBeLessThan(30);
    expect(t.imgs[bgId].ruoli.sort()).toEqual(["pc_a", "pc_b", "spett"]);
    /* rivelare la nebbia rifà lo sfondo e fa comparire il goblin */
    await page.evaluate(() => { M.fog.shown = M.fog.shown.map(() => "1111111111"); saveSoon(); });
    await expect.poll(async () => (await T(page)).cache.spett?.map?.map?.objects?.length, { timeout: 8000 }).toBe(4);
    await expect.poll(async () => (await T(page)).cache.spett?.map?.map?.bg?.img, { timeout: 8000 }).not.toBe(bgId);
    expect((await T(page)).imgs[bgId]).toBeUndefined();
  });

  test("gesti dal vivo, mappe separate e handout per un solo telefono", async ({ page }) => {
    const ids = await seed(page);
    await openTable(page); await closePanel(page);
    /* spostamento di un token visibile: parte subito; di uno nascosto no */
    await page.evaluate(() => { window.__tav.log = []; pvLive({ t: "mv", id: M.id, o: "o_orc", x: 3, y: 4 }); });
    await page.waitForTimeout(150);
    await page.evaluate(() => pvLive({ t: "mv", id: M.id, o: "o_spy", x: 3, y: 4 }));
    await page.evaluate(() => pingAt(2, 2));
    await page.waitForTimeout(300);
    const log = (await T(page)).log.map(([r, t, d]) => r + ":" + t + ":" + JSON.parse(d).o);
    expect(log).toEqual(expect.arrayContaining(["spett:mv:o_orc", "pc_a:mv:o_orc", "spett:ping:undefined"]));
    expect(log.join()).not.toContain("o_spy");
    /* mappe separate: Bruno nella taverna, gli altri seguono la TV */
    await page.evaluate(id => { const c = tavCfg(); c.sep = true; c.map.pc_b = id; dbSet("tavolo", c); }, ids.taverna);
    await expect.poll(async () => (await T(page)).cache.pc_b?.map?.map?.id).toBe(ids.taverna);
    const c = (await T(page)).cache;
    expect(c.pc_a.map.map.id).toBe(ids.cripta); expect(c.spett.map.map.id).toBe(ids.cripta);
    expect(c.pc_b.meta.mappa).toBe("Taverna");
    /* gli spostamenti nella cripta non arrivano a chi sta nella taverna */
    await page.evaluate(() => { window.__tav.log = []; pvLive({ t: "mv", id: M.id, o: "o_orc", x: 2, y: 4 }); }); await page.waitForTimeout(200);
    expect((await T(page)).log.map(x => x[0]).sort()).toEqual(["pc_a", "spett"]);
    /* handout solo per Aria dal pannello degli handout: la TV non cambia */
    await page.evaluate(() => scrPick());
    await expect(page.locator("#scrToBox")).toBeVisible();
    await page.selectOption("#scrTo", "pc_a");
    await page.fill("#scrTB", "Il biglietto nella tasca della guardia");
    await page.click(".scr-pick .btn.gold");
    await expect.poll(async () => ((await T(page)).cache.pc_a.scrp || {}).scr).toMatchObject({ mode: "txt", body: "Il biglietto nella tasca della guardia" });
    expect((await T(page)).cache.spett.scrp).toBeUndefined();
    await expect(page.locator("#pvNow")).toHaveText("Ora: la mappa");
    /* schermo nero per tutti; «Torna alla mappa» toglie anche l'handout privato */
    await page.click("#scrBlackBtn");
    await expect.poll(async () => (await T(page)).cache.pc_b?.scr?.scr?.mode).toBe("black");
    await page.click("#scrMapBtn");
    await expect.poll(async () => (await T(page)).cache.pc_a?.scrp?.scr?.mode).toBe("map");
    await expect.poll(async () => (await T(page)).cache.spett?.scr?.scr?.mode).toBe("map");
  });
});

test("nel browser (sito) non c'è nulla del tavolo", async ({ page }) => {
  await page.goto("/maps/index.html"); await page.waitForTimeout(400);
  await expect(page.locator("#tavBtn")).toBeHidden();
  expect(await page.locator("#snTavolo").count()).toBe(0);
  await page.evaluate(() => tavOpen());
  expect(await page.locator(".tav-ov").count()).toBe(0);
});

/* ---- lato telefono: server finto con routeWebSocket ---- */
test.describe("telefono", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  async function phone(browser, msgs, opts = {}) {
    /* un PG vero, creato dalle Schede PG */
    const setup = await browser.newContext(); const sp = await setup.newPage();
    await sp.goto("/characters/index.html"); await sp.evaluate(async () => { localStorage.clear(); window.uiPrompt = async () => "3"; await generateRandom(); C.name = "Aria Ventolesta"; saveChar(); });
    const ch = await sp.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_chars"))[0]); await setup.close();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true }), page = await ctx.newPage();
    const S = { sockets: [], urls: [], errs: [] };
    page.on("pageerror", e => S.errs.push(String(e).split("\n")[0]));
    await ctx.route(/\/img\//, async r => { S.urls.push(r.request().url());
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
      await r.fulfill({ status: 200, contentType: "image/png", body: png }); });
    await ctx.routeWebSocket(/\/ws\?/, ws => { S.sockets.push(ws); if (opts.refuse) { ws.close(); return; } (typeof msgs === "function" ? msgs(ch) : msgs).forEach(m => ws.send(JSON.stringify(m))); });
    S.send = m => S.sockets[S.sockets.length - 1].send(JSON.stringify(m));
    return { page, ctx, ch, S };
  }
  const MAP = { id: "map_x", v: 1, name: "Cripta", grid: { type: "square", w: 8, h: 5, cell: 5, unit: "ft" }, palette: [{ k: "floor", pattern: "stone", color: "#6b5a45", tex: "tex_pav" }],
    terrain: Array(5).fill("00000000"), areas: [], fog: { on: false, shown: [] }, notes: "", players: { pcHp: true, names: "all", init: false },
    objects: [{ id: "o1", type: "token", x: 1, y: 1, size: 1, icon: "goblin-head", label: "Orco", alias: "Orco", vis: "all", trk: "t2" }] };
  const base = ch => [
    { t: "meta", ruolo: ch.id, pg: { id: ch.id, name: ch.name }, camp: "La Maledizione", mappa: "Cripta", sep: false },
    { t: "chars", chars: [ch] },
    { t: "trk", trk: { on: true, round: 3, turn: 0, fx: [], list: [{ id: "t1", name: ch.name, pc: true, charId: ch.id, init: 17, hp: 5, hpMax: 9, cond: [] }, { id: "t2", name: "Orco", pc: false, init: 9, hp: 0, cond: ["Prono"] }] } },
    { t: "map", map: MAP }];

  test("mappa, iniziativa e scheda in sola lettura; handout privato che si chiude dal telefono", async ({ browser }) => {
    const { page, ctx, ch, S } = await phone(browser, base);
    await page.goto("/tavolo/?k=CODICE_ARIA");
    await expect(page.locator("#hName")).toHaveText("Aria Ventolesta");
    await expect(page.locator("#hSub")).toHaveText("La Maledizione · Cripta");
    await expect(page.locator("#dot")).toHaveClass(/on/);
    expect(S.sockets[0].url()).toContain("k=CODICE_ARIA");
    /* mappa: la vista giocatori nel riquadro, con le immagini scaricate col codice */
    const map = page.frameLocator("#pMap iframe");
    await expect(map.locator(".obj")).toHaveCount(1);
    await expect(map.locator(".obj .lbl")).toContainText("Orco");
    expect(S.urls.some(u => u.includes("/img/tex_pav?k=CODICE_ARIA"))).toBe(true);
    /* movimento dal vivo */
    S.send({ t: "mv", id: "map_x", o: "o1", x: 5, y: 3 });
    await expect.poll(() => map.locator(".obj").evaluate(e => e.style.left)).toBe(5 * 32 + "px");
    /* trascinare la mappa col dito la libera; «Segui il master» la riporta */
    const box = await page.locator("#pMap iframe").boundingBox();
    await page.mouse.move(box.x + 200, box.y + 300); await page.mouse.down(); await page.mouse.move(box.x + 120, box.y + 220, { steps: 5 }); await page.mouse.up();
    await expect(map.locator("#pvFollow")).toBeVisible();
    await map.locator("#pvFollow").click();
    await expect(map.locator("#pvFollow")).toBeHidden();
    /* iniziativa: il proprio PG in evidenza, il mostro a terra */
    await page.click('nav button[data-tab="pIni"]');
    await expect(page.locator("#pIni h2")).toContainText("Round 3");
    await expect(page.locator("#pIni .r.me")).toContainText("(tu)");
    await expect(page.locator("#pIni .r.on")).toContainText("Aria Ventolesta");
    await expect(page.locator("#iniB")).toHaveClass(/on/);
    await expect(page.locator("#pIni .r.dead")).toContainText("Orco");
    /* scheda: solo la scheda, senza barra né comandi; nessun salvataggio */
    await page.click('nav button[data-tab="pSheet"]');
    const sh = page.frameLocator("#pSheet iframe");
    await expect(sh.locator(".pname")).toHaveText("Aria Ventolesta");
    await expect(sh.locator(".sheetbar")).toBeHidden();
    await expect(sh.locator(".suite-nav")).toBeHidden();
    await expect(sh.locator(".sh-tabs")).toBeVisible();
    /* niente riposi né condizioni da cambiare (restano al master); i ± dei PF sì, vanno al master come richieste (tests/38) */
    expect(await sh.locator(".pm-head:visible, .cond-tgl:visible").count()).toBe(0);
    /* i PF arrivano dal master */
    const upd = JSON.parse(JSON.stringify(ch)); upd.data.play = Object.assign({}, upd.data.play || {}, { hp: 3, thp: 0, cond: ["Avvelenato"] }); upd.syncTs = Date.now();
    S.send({ t: "chars", chars: [upd] });
    await expect(sh.locator(".sh-combat .cbox", { hasText: "Punti Ferita" }).locator(".cv")).toHaveText(/^3\//);
    await expect(sh.locator(".cond-chip.on")).toHaveText("Avvelenato");
    expect(await page.evaluate(() => localStorage.getItem("dnd5e_draft"))).toBe(null);
    /* handout privato: la pagina torna sulla mappa e lo mostra; ✕ lo chiude solo qui */
    S.send({ t: "scrp", scr: { mode: "txt", title: "Biglietto", body: "Ci vediamo al molo <b>stanotte</b>" } });
    await expect(page.locator("#pMap")).toHaveClass(/on/);
    await expect(map.locator("#pvScr .pv-txt")).toContainText("Ci vediamo al molo <b>stanotte</b>");
    await page.click("#priv");
    await expect(map.locator("#pvScr")).toHaveCount(0);
    /* schermo nero di tutti */
    S.send({ t: "scr", scr: { mode: "black", text: "Pausa" } });
    await expect(map.locator("#pvScr .pv-black")).toContainText("Pausa");
    expect(S.errs).toEqual([]);
    await ctx.close();
  });

  test("spettatore: niente scheda; senza codice o con codice non valido lo dice", async ({ browser }) => {
    const { page, ctx } = await phone(browser, ch => [{ t: "meta", ruolo: "spett", pg: null, camp: "C", mappa: "", sep: false }, { t: "map", map: null }, { t: "trk", trk: { on: false, list: [], turn: -1, round: 0 } }]);
    await page.goto("/tavolo/?k=SPETT");
    await expect(page.locator("#hName")).toHaveText("Spettatore");
    await expect(page.locator("#tabSheet")).toBeHidden();
    await expect(page.locator("#noMap")).toBeVisible();
    await page.click('nav button[data-tab="pIni"]');
    await expect(page.locator("#pIni")).toContainText("Nessun combattimento in corso");
    await page.goto("/tavolo/");
    await expect(page.locator("#msg")).toContainText("inquadrando il QR code");
    await ctx.close();
    const r = await phone(browser, [], { refuse: true });
    await r.page.goto("/tavolo/?k=VECCHIO");
    await expect(r.page.locator("#msg")).toContainText("Non riesco a collegarmi al tavolo", { timeout: 15000 });
    await r.ctx.close();
  });
});
