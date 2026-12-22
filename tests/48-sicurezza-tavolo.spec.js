// Sicurezza del tavolo sui telefoni: cosa può trapelare dai gesti dal vivo e dalla tavolozza della mappa, cosa può scrivere un
// telefono sulla scheda e nel riepilogo della sessione, cosa succede quando cambia un codice, le pagine del telefono con le
// regole (CSP) del server. Il server ha i suoi test in src-tauri/src/tavolo.rs.
const { test, expect } = require("./helpers");
const fs = require("fs"), path = require("path");

/* comandi di src-tauri/src/tavolo.rs simulati: __tav.req è la coda delle richieste, __tav.log ciò che parte */
const FAKE = () => {
  const T = window.__tav = { on: false, keys: {}, cache: {}, imgs: {}, log: [], req: [] };
  const stato = () => T.on ? { attivo: true, porta: 7337, ips: ["192.168.1.20"], collegati: {}, imgs: Object.keys(T.imgs) } : { attivo: false, ips: ["192.168.1.20"] };
  window.__TAURI_INTERNALS__ = { invoke: async (cmd, a) => {
    switch (cmd) {
      case "dati_info": return { cartella: null, prima: false };
      case "agg_versione": return "2.4.9"; case "agg_controlla": return null;
      case "tavolo_stato": return stato();
      case "tavolo_avvia": { const v = T.keys; T.on = true; T.keys = a.chiavi;   // come set_keys: a chi cambia codice si tolgono i messaggi tenuti
        const uguali = new Set(Object.keys(a.chiavi).filter(k => v[k] === a.chiavi[k]).map(k => a.chiavi[k]));
        Object.keys(T.cache).forEach(r => { if (!uguali.has(r)) delete T.cache[r]; }); return stato(); }
      case "tavolo_ferma": T.on = false; return null;
      case "tavolo_invia": a.ruoli.forEach(r => { T.log.push([r, a.tipo, a.dati]); if (a.tieni) (T.cache[r] = T.cache[r] || {})[a.tipo] = JSON.parse(a.dati); }); return a.ruoli.length;
      case "tavolo_img": if (a.b64) T.imgs[a.id] = { ruoli: a.ruoli }; else T.imgs[a.id].ruoli = a.ruoli; return null;
      case "tavolo_img_elimina": a.ids.forEach(i => delete T.imgs[i]); return null;
      case "tavolo_qr": return "<svg></svg>";
      case "tavolo_richieste": return T.req.splice(0);
    }
    throw new Error("comando sconosciuto " + cmd);
  } };
};
/* mappa con la metà destra sotto la nebbia, dove c'è un terreno personalizzato dal nome rivelatore */
async function seed(page) {
  await page.goto("/maps/index.html");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("dnd5e_chars", JSON.stringify([{ id: "pc_a", name: "Aria", data: { name: "Aria", race: "Elf", cls: "Ranger", play: { hp: 20, thp: 0, slots: {}, res: { ki: 1 } } }, st: { name: "Aria", hpM: 24, hpC: 20 } }]));
    const m = blankMap("Cripta", 10, 6, "room"); m.fog = { on: true, shown: Array.from({ length: 6 }, () => "1111100000") };
    m.palette.push({ k: "c_vista", n: "Pavimento rituale", pattern: "stone", color: "#556677" }, { k: "c_lich", n: "Tomba del re lich", pattern: "stone", color: "#7a6a58" });
    const n = m.palette.length;
    m.terrain[1] = m.terrain[1].slice(0, 3) + CH[n - 2] + m.terrain[1][4] + CH[n - 1].repeat(5);
    m.objects = [{ id: "o_orc", type: "token", x: 2, y: 3, size: 1, icon: "goblin-head", label: "Orco" }, { id: "o_pc", type: "token", x: 1, y: 1, size: 1, icon: "visored-helm", label: "Aria", ref: { t: "pc", id: "pc_a" } }];
    localStorage.setItem("dnd5e_maps", JSON.stringify([normalizeMap(m)]));
  });
  await page.reload(); await page.waitForTimeout(600);
  await page.evaluate(() => tavOpen()); await page.click('.tav-ov button[data-a="on"]');
  await expect.poll(() => page.evaluate(() => window.__tav.cache.spett?.map?.map?.objects?.length), { timeout: 8000 }).toBe(2);
}
const sent = (page, f) => page.evaluate(f => { window.__tav.log = []; eval(f); return window.__tav.log.filter(l => l[0] === "spett").map(l => JSON.parse(l[2])); }, f);
const charRes = page => page.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_chars"))[0].data.play.res);

test.describe("lato master", () => {
  test.beforeEach(async ({ context }) => { await context.addInitScript(FAKE); });

  test("trascinando un mostro nella nebbia o al buio la sua posizione non parte; i terreni nascosti non hanno nome", async ({ page }) => {
    await seed(page);
    const map = await page.evaluate(() => window.__tav.cache.spett.map.map);
    expect(JSON.stringify(map)).toContain("Pavimento rituale");
    expect(JSON.stringify(map)).not.toContain("Tomba del re lich");
    expect(map.palette.length).toBe(await page.evaluate(() => M.palette.length));   // gli indici del terreno restano validi
    const mv = (x, y) => `tavMsg({t:"mv",id:M.id,o:"o_orc",x:${x},y:${y}})`;
    const mvp = (a, b) => `tavMsg({t:"mvp",id:M.id,o:"o_orc",p:{a:{x:${a[0]},y:${a[1]}},b:{x:${b[0]},y:${b[1]}},tot:10,spd:30}})`;
    expect(await sent(page, mv(3, 3))).toEqual([expect.objectContaining({ t: "mv", o: "o_orc", x: 3, y: 3 })]);
    expect((await sent(page, mvp([2, 3], [3, 3])))[0].p).toMatchObject({ b: { x: 3, y: 3 } });
    /* nella nebbia: né posizione né percorso, nemmeno come partenza */
    expect(await sent(page, mv(8, 4))).toEqual([]);
    expect((await sent(page, mvp([3, 3], [8, 4])))[0].p).toBe(null);
    expect((await sent(page, mvp([8, 4], [3, 3])))[0].p).toBe(null);
    /* al buio, senza nebbia: il mostro no, il PG sì */
    await page.evaluate(() => { const m = JSON.parse(JSON.stringify(M)); m.fog = { on: false, shown: [] }; m.light = "dark"; m.objects.push({ id: "o_torcia", type: "prop", x: 1, y: 2, size: 1, icon: "torch", light: { b: 5, d: 0 }, label: "" }); m.objects.find(o => o.id === "o_orc").x = 2; m.objects.find(o => o.id === "o_orc").y = 2; tavMsg({ t: "map", map: m }); });
    await expect.poll(() => page.evaluate(() => window.__tav.cache.spett.map.map.objects.map(o => o.id).sort().join())).toBe("o_orc,o_pc,o_torcia");
    expect(await sent(page, mv(8, 4))).toEqual([]);
    expect((await sent(page, `tavMsg({t:"mv",id:M.id,o:"o_pc",x:8,y:3})`)).length).toBe(1);
  });

  test("un telefono non può riempire la scheda di risorse inventate né svuotare il riepilogo della sessione", async ({ page }) => {
    await seed(page);
    await page.evaluate(() => {
      const r = q => window.__tav.req.push(["pc_a", JSON.stringify(q)]);
      for (const key of ["constructor", "__proto__", "toString"]) { r({ a: "res", key, d: 1, max: 3 }); r({ a: "pip", f: "res", l: key, k: 0 }); }
      for (let i = 0; i < 90; i++) r({ a: "res", key: "x" + i, d: 1, max: 3 });
      r({ a: "res", key: "ki", d: 1, max: 5 });   // quella vera funziona ancora
    });
    await expect.poll(async () => (await charRes(page)).ki, { timeout: 8000 }).toBe(2);
    const res = await charRes(page);
    expect(Object.keys(res).length).toBe(60);
    for (const k of ["constructor", "toString"]) expect(Object.keys(res)).not.toContain(k);
    const L = await page.evaluate(() => {
      dbSet("sessLog", { live: { id: "s1", start: Date.now(), snap: {} }, log: [{ t: 1, k: "map", txt: "Cripta" }, { t: 2, k: "combat", txt: "Vinto" }] });
      for (let i = 0; i < 450; i++) tavApply("pc_a", { a: "roll", l: "T" + i, txt: "", tot: 25, nat: 20 });
      return dbGet("sessLog", {}).log;
    });
    expect(L.length).toBe(400);
    expect(L.slice(0, 2).map(e => e.k)).toEqual(["map", "combat"]);
    expect(L[399].txt).toContain("T449");
  });

  test("codice rigenerato: chi entra col nuovo riceve tutto da capo", async ({ page }) => {
    await seed(page);
    const old = await page.evaluate(() => tavCfg().tok[TAV_SP]);
    await page.click('.tav-ov button[data-regen="spett"]');
    await expect.poll(() => page.evaluate(() => tavCfg().tok[TAV_SP])).not.toBe(old);
    await expect.poll(() => page.evaluate(() => Object.keys(window.__tav.cache.spett || {}).sort().join()), { timeout: 8000 }).toBe("chars,map,meta,trk");
    expect(await page.evaluate(o => o in window.__tav.keys, old)).toBe(false);
  });
});

/* lato telefono: le pagine con la stessa CSP che manda il server (la riga si legge da tavolo.rs) */
test.describe("telefono", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });
  test("le regole del server lasciano funzionare mappa, scheda e handout, e bloccano le chiamate ad altri siti", async ({ page, context }) => {
    const rs = fs.readFileSync(path.join(__dirname, "../src-tauri/src/tavolo.rs"), "utf8");
    const csp = (/const CSP: &str = "([^"]+)";/.exec(rs) || [])[1];
    expect(csp).toContain("connect-src 'self'{WS};");
    await page.goto("/characters/index.html");
    const ch = await page.evaluate(async () => { localStorage.clear(); window.uiPrompt = async () => "3"; await generateRandom(); C.name = "Aria"; saveChar(); const c = JSON.parse(localStorage.getItem("dnd5e_chars"))[0]; localStorage.clear(); return c; });
    await context.route(/\/(tavolo|maps|characters)\/(index\.html)?(\?.*)?$/, async r => { const resp = await r.fetch(); await r.fulfill({ response: resp, headers: { ...resp.headers(), "content-security-policy": csp.replace("{WS}", " ws://localhost:4173"), "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" } }); });
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
    await context.route(/\/img\//, r => r.fulfill({ status: 200, contentType: "image/png", body: png }));
    let sock; await context.routeWebSocket(/\/ws\?/, ws => { sock = ws; [
      { t: "meta", ruolo: ch.id, pg: { id: ch.id, name: "Aria" }, camp: "C", mappa: "Cripta", sep: false }, { t: "chars", chars: [ch] }, { t: "trk", trk: { on: false, list: [], turn: -1, round: 0 } },
      { t: "map", map: { id: "map_x", v: 1, name: "Cripta", grid: { type: "square", w: 8, h: 5, cell: 5, unit: "ft" }, palette: [{ k: "floor", pattern: "stone", color: "#6b5a45", tex: "tex_pav" }], terrain: Array(5).fill("00000000"), areas: [], fog: { on: false, shown: [] }, notes: "",
        players: { pcHp: true, names: "all", init: false }, objects: [{ id: "o1", type: "token", x: 1, y: 1, size: 1, icon: "goblin-head", label: "Orco", vis: "all" }] } }].forEach(m => ws.send(JSON.stringify(m))); });
    const bad = []; page.on("console", m => { if (/Content Security Policy/i.test(m.text())) bad.push(m.text().slice(0, 200)); });
    await page.goto("/tavolo/?k=PROVA");
    const map = page.frameLocator("#pMap iframe"), sh = page.frameLocator("#pSheet iframe");
    await expect(map.locator(".obj")).toHaveCount(1, { timeout: 15000 });
    await page.click('nav button[data-tab="pSheet"]');
    await expect(sh.locator(".pname")).toHaveText("Aria");
    sock.send(JSON.stringify({ t: "scr", scr: { mode: "img", id: "img_h" } }));
    await expect(map.locator("#pvScr img")).toBeVisible();
    expect(await map.locator("#pvScr img").evaluate(async i => { await i.decode(); return i.naturalWidth; })).toBe(1);
    expect(bad).toEqual([]);
    /* un indirizzo esterno invece è fermato dalle regole, prima di uscire dal telefono */
    const via = await page.evaluate(() => new Promise(res => { document.addEventListener("securitypolicyviolation", e => res(e.effectiveDirective), { once: true }); fetch("https://esempio.invalid/x").catch(() => {}); setTimeout(() => res("non bloccato"), 3000); }));
    expect(via).toBe("connect-src");
  });
});
