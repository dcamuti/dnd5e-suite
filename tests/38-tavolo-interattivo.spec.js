// Telefoni interattivi: le richieste dei telefoni (PF, slot, risorse, TS contro morte, ispirazione, tiri, iniziativa)
// arrivano alla pagina del master, che le controlla e le applica; il telefono le manda dalla scheda e dall'iniziativa.
const { test, expect } = require("./helpers");

/* lato master: comandi di src-tauri/src/tavolo.rs simulati; window.__tav.req è la coda delle richieste */
const FAKE = () => {
  const T = window.__tav = { on: false, keys: {}, req: [] };
  const stato = () => T.on ? { attivo: true, porta: 7337, ips: ["192.168.1.20"], collegati: {}, imgs: [] } : { attivo: false, ips: ["192.168.1.20"] };
  window.__TAURI_INTERNALS__ = { invoke: async (cmd, a) => {
    switch (cmd) {
      case "dati_info": return { cartella: null, prima: false };
      case "agg_versione": return "1.9.2"; case "agg_controlla": return null;
      case "tavolo_stato": return stato();
      case "tavolo_avvia": T.on = true; T.keys = a.chiavi; return stato();
      case "tavolo_ferma": T.on = false; return null;
      case "tavolo_invia": return a.ruoli.length;
      case "tavolo_img": case "tavolo_img_elimina": return null;
      case "tavolo_qr": return "<svg></svg>";
      case "tavolo_richieste": return T.req.splice(0);
    }
    throw new Error("comando sconosciuto " + cmd);
  } };
};
async function seed(page) {
  await page.goto("/encounters/index.html");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("dnd5e_chars", JSON.stringify([
      { id: "pc_a", name: "Aria", data: { name: "Aria", race: "Elf", cls: "Ranger", play: { hp: 20, thp: 0, slots: {}, res: {}, insp: true } }, st: { name: "Aria", hpM: 24, hpC: 20 } },
      { id: "pc_b", name: "Bruno", data: { name: "Bruno", race: "Dwarf", cls: "Cleric" }, st: { name: "Bruno", hpM: 27, hpC: 27 } }]));
    localStorage.setItem("dnd5e_enc_trk", JSON.stringify({ round: 0, turn: -1, fx: [], list: [
      { id: "t1", name: "Aria", pc: true, charId: "pc_a", init: null, hp: 20, hpMax: 24, cond: [] },
      { id: "t2", name: "Orco", pc: false, init: 12, hp: 15, hpMax: 15, cond: [] }] }));
  });
  await page.reload(); await page.waitForTimeout(600);
  await page.evaluate(() => tavOpen()); await page.click('.tav-ov button[data-a="on"]');
  await expect.poll(() => page.evaluate(() => TAV.on && !!TAV.rq)).toBe(true);
}
const send = (page, ruolo, q) => page.evaluate(([r, q]) => window.__tav.req.push([r, typeof q === "string" ? q : JSON.stringify(q)]), [ruolo, q]);
const play = page => page.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_chars")).find(c => c.id === "pc_a").data.play);
const row = page => page.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_enc_trk")).list.find(u => u.id === "t1"));

test.describe("lato master", () => {
  test.beforeEach(async ({ context }) => { await context.addInitScript(FAKE); });

  test("PF, slot, risorse e ispirazione arrivano subito sulla scheda e nel tracker, col registro e Annulla", async ({ page }) => {
    await seed(page);
    await send(page, "pc_a", { a: "hp", d: -5 });
    await expect.poll(async () => (await play(page)).hp).toBe(15);
    expect((await row(page)).hp).toBe(15);
    /* il tracker degli Incontri aperto in questa pagina si aggiorna */
    expect(await page.evaluate(() => TRK.list.find(u => u.id === "t1").hp)).toBe(15);
    await expect(page.locator("#tavLog")).toContainText("Aria −5 PF (15/24)");
    await send(page, "pc_a", { a: "hp", d: 99 });
    await expect.poll(async () => (await play(page)).hp).toBe(24);   // non oltre il massimo
    await send(page, "pc_a", { a: "pip", f: "slot", k: 0, l: 2 });
    await send(page, "pc_a", { a: "res", key: "ki", d: 2, max: 5 });
    await send(page, "pc_a", { a: "insp" });
    await expect.poll(async () => { const p = await play(page); return [p.slots[2], p.res.ki, p.insp] }).toEqual([1, 2, false]);
    /* «Annulla» dal registro: torna come prima */
    await page.locator("#tavLog .tav-lr", { hasText: "+99" }).getByRole("button", { name: "Annulla" }).click();
    expect((await play(page)).hp).toBe(15);
    expect((await row(page)).hp).toBe(15);
    await expect(page.locator("#tavLog .tav-lr.undone")).toHaveCount(1);
  });

  test("solo sul proprio PG, elenco chiuso e valori controllati; lo spettatore non può nulla", async ({ page }) => {
    await seed(page);
    const before = await page.evaluate(() => localStorage.getItem("dnd5e_chars"));
    for (const [r, q] of [["spett", { a: "hp", d: -5 }], ["pc_x", { a: "hp", d: -5 }], ["pc_a", { a: "hp", d: "molto" }], ["pc_a", { a: "hp", d: -5000 }],
      ["pc_a", { a: "cond", c: "Prono" }], ["pc_a", { a: "pip", f: "slot", k: 0, l: 12 }], ["pc_a", { a: "res", key: "<b>", d: 1, max: 3 }], ["pc_a", "non json"], ["pc_a", { a: "__proto__" }]])
      await send(page, r, q);
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => localStorage.getItem("dnd5e_chars"))).toBe(before);
    expect(await page.evaluate(() => TAV_LOG.length)).toBe(0);
    /* Bruno non ha ispirazione: niente da spendere */
    await send(page, "pc_b", { a: "insp" }); await page.waitForTimeout(800);
    expect(await page.evaluate(() => TAV_LOG.length)).toBe(0);
  });

  test("tiri: nel registro, avviso al master e messaggio per la TV; iniziativa solo prima del combattimento e una volta", async ({ page, context }) => {
    await seed(page);
    const tv = await context.newPage(); await tv.goto("/maps/index.html");
    await tv.evaluate(() => { window.__rolls = []; new BroadcastChannel("dnd5e-maps").onmessage = e => { if (e.data.t === "roll") window.__rolls.push(e.data) } });
    await send(page, "pc_a", { a: "roll", l: "Percezione", txt: "(17)+3", tot: 20, nat: 17 });
    await expect(page.locator("#uiNote")).toContainText("Aria · Percezione: 20");
    await expect.poll(() => tv.evaluate(() => window.__rolls.length)).toBe(1);
    expect(await tv.evaluate(() => window.__rolls[0])).toMatchObject({ who: "Aria", l: "Percezione", tot: 20 });
    await send(page, "pc_a", { a: "init", v: 18 });
    await expect.poll(async () => (await row(page)).init).toBe(18);
    await send(page, "pc_a", { a: "init", v: 3 }); await page.waitForTimeout(800);
    expect((await row(page)).init).toBe(18);   // già tirata: resta
  });
});

/* lato telefono: server finto */
test.describe("telefono", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });
  test("dalla scheda partono le richieste; i tiri si vedono sul telefono; l'iniziativa si tira quando il master la chiede", async ({ browser }) => {
    const setup = await browser.newContext(); const sp = await setup.newPage();
    await sp.goto("/characters/index.html"); await sp.evaluate(async () => { localStorage.clear(); window.uiPrompt = async () => "3"; await generateRandom(); C.name = "Aria Ventolesta"; saveChar(); });
    const ch = await sp.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_chars"))[0]); await setup.close();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true }), page = await ctx.newPage();
    const got = [], errs = []; let sock = null; page.on("pageerror", e => errs.push(String(e)));
    await ctx.routeWebSocket(/\/ws\?/, ws => { sock = ws; ws.onMessage(m => got.push(JSON.parse(m)));
      [{ t: "meta", ruolo: ch.id, pg: { id: ch.id, name: ch.name }, camp: "", mappa: "", sep: false }, { t: "chars", chars: [ch] },
        { t: "trk", trk: { on: false, round: 0, turn: -1, fx: [], list: [{ id: "t1", name: ch.name, pc: true, charId: ch.id, init: null, hp: 9, hpMax: 9, cond: [] }] } }].forEach(m => ws.send(JSON.stringify(m))); });
    await page.goto("/tavolo/?k=CODICE");
    await expect(page.locator("#iniB")).toHaveClass(/on/);
    await page.click('nav button[data-tab="pIni"]');
    await page.click("#iniRoll");
    await expect.poll(() => got.filter(q => q.a === "init").length).toBe(1);
    const ini = got.find(q => q.a === "init"); expect(ini.v).toBeGreaterThanOrEqual(-4); expect(ini.v).toBeLessThanOrEqual(26);
    await expect(page.locator("#iniRoll")).toBeDisabled();
    await page.click('nav button[data-tab="pSheet"]');
    const sh = page.frameLocator("#pSheet iframe");
    await expect(sh.locator(".pname")).toHaveText("Aria Ventolesta");
    /* PF: −1 dalla scheda */
    await sh.locator(".sh-combat .cbox", { hasText: "Punti Ferita" }).locator(".pm-btn", { hasText: "-1" }).click();
    await expect.poll(() => got.some(q => q.a === "hp" && q.d === -1)).toBe(true);
    /* tiro salvezza: il risultato sul telefono e al master */
    await sh.locator(".sh-tab", { hasText: "Abilità" }).click().catch(() => {});
    await sh.locator(".rollable").first().click();
    await expect.poll(() => got.some(q => q.a === "roll" && typeof q.tot === "number")).toBe(true);
    await expect(sh.locator("#diceLog")).not.toBeEmpty();
    /* condizioni e riposi restano al master */
    expect(await sh.locator(".cond-tgl:visible, .pm-head:visible").count()).toBe(0);
    expect(errs).toEqual([]);
    await ctx.close();
  });
});
