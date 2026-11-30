// Schede PG: generazione, salvataggio, eliminazione con Annulla, salita di livello dal Diario, regole di stampa.
const { test, expect, open, ls, setLs, makeChar } = require("./helpers");

test("genera, salva, elimina con Annulla; nomi con apostrofi e virgolette non rompono i pulsanti", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  const id = await makeChar(page, `Ser "Lupo" D'Arco & <figlio>`, 5);
  expect(id).toMatch(/^pc_[0-9a-z]+_[0-9a-z]{8}$/);
  expect((await ls(page, "dnd5e_chars"))[0].st.lv).toBe(5);
  await page.evaluate(() => openCharModal());
  await page.locator("#charModal button[aria-label=\"Elimina\"]").first().click();
  expect((await ls(page, "dnd5e_chars")).length).toBe(0);
  await page.click("#uiUndo button");
  expect((await ls(page, "dnd5e_chars"))[0].name).toBe(`Ser "Lupo" D'Arco & <figlio>`);
});

test("«Genera»: Annulla nella finestra del livello non crea un personaggio", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { window.__uiQueue = ["no"]; }); await page.evaluate(() => generateRandom());
  await expect(page.locator("#sheetWrap")).toBeHidden();
});

test("creazione guidata: tutti i passi senza errori per più personaggi casuali", async ({ page }) => {
  await open(page, "characters");
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => generateRandom()); await page.waitForTimeout(150);
    await page.evaluate(() => startWizard(true));
    for (let s = 0; s < 14; s++) await page.evaluate(() => { for (const q of [".spell-item", ".info-btn", ".chip"]) [...document.querySelectorAll(q)].slice(0, 2).forEach(e => e.click()); nextStep(); });
  }
});

test("salita di livello dal Diario: il link apre la scheda giusta e il livello si aggiorna senza duplicati", async ({ page, context }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  const id = await makeChar(page, "Aria", 3);
  const j = await context.newPage(); await j.goto("/journal/index.html"); await j.waitForTimeout(300);
  await j.evaluate(i => { DIA.xp.mode = "xp"; xpInit(); DIA.xp.pcs[i].xp = 2700; save(); renderXp(); }, id);
  const href = await j.locator("#xpBody a.btn").getAttribute("href"); expect(href).toContain(`#lvup=${id}&to=4`);
  const c = await context.newPage(); await c.goto("/journal/" + href); await c.waitForTimeout(500);
  expect(await c.evaluate(() => C.id)).toBe(id);
  await c.evaluate(() => { C.level = 4; renderStep(); });
  for (let s = 0; s < 14; s++) await c.evaluate(() => { try { autoOpts() } catch (e) {} try { autoSpells() } catch (e) {} try { autoAsi() } catch (e) {} nextStep(); });
  await c.evaluate(() => saveChar());
  const all = await ls(c, "dnd5e_chars"); expect(all.length).toBe(1); expect(all[0].st.lv).toBe(4);
});

test("stampa: i riquadri non si spezzano tra le pagine, quelli lunghi solo tra le voci", async ({ page }) => {
  await open(page, "characters"); await makeChar(page, "Aria", 14);
  await page.emulateMedia({ media: "print" });
  const css = await page.evaluate(() => { const g = (sel, p) => { const e = document.querySelector(sel); return e ? getComputedStyle(e)[p] : null; };
    return { box: g(".sh-box:not(.sh-spells):not(.sh-long)", "breakInside"), head: g(".sh-box h3", "breakAfter"), row: g(".sh-list li", "breakInside"), header: getComputedStyle(document.querySelector(".app-header")).display }; });
  expect(css).toEqual({ box: "avoid", head: "avoid", row: "avoid", header: "none" });
});

test("stampa compatta: niente descrizioni né personalità, meno pagine, e la stampa normale resta intera", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "il numero di pagine del PDF si può misurare solo con Chromium");
  await open(page, "characters"); await makeChar(page, "Aria", 9);
  const pages = async () => ((await page.pdf({ format: "A4", printBackground: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  await page.emulateMedia({ media: "print" });
  const full = await pages(), names = await page.evaluate(() => document.querySelectorAll(".sh-list li > b, .sh-trait > b").length);
  expect(await page.evaluate(() => [...document.querySelectorAll(".ft-desc")].some(e => e.offsetParent))).toBe(true);
  await page.evaluate(() => document.documentElement.classList.add("print-compact"));
  const vis = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).length, sel);
  expect(await vis(".ft-desc")).toBe(0); expect(await vis(".sh-pers")).toBe(0);
  expect(await vis(".sh-list li > b, .sh-trait:not(.sh-xtra) > b")).toBeGreaterThan(5);            // i nomi restano
  expect(await vis(".sh-combat .cbox")).toBeGreaterThan(5); expect(await vis(".sh-line")).toBeGreaterThan(20);
  const compact = await pages(); expect(compact).toBeLessThan(full); expect(compact).toBeLessThanOrEqual(2); expect(names).toBeGreaterThan(5);
  /* il pulsante mette la classe solo per la durata della stampa */
  await page.evaluate(() => { document.documentElement.classList.remove("print-compact"); window.print = () => { window.__cls = document.documentElement.classList.contains("print-compact"); window.dispatchEvent(new Event("afterprint")); }; printCompact(); });
  expect(await page.evaluate(() => [window.__cls, document.documentElement.classList.contains("print-compact")])).toEqual([true, false]);
});

/* Umano Variante e Tiefling Ferino: i bonus della sottorazza prendono il posto di quelli della razza (non si sommano) */
const ANDER = { race: "Human", sub: "Variant Human", cls: "Artificer", subclass: "Artillerist", level: 12, method: "array",
  base: { str: 8, dex: 15, con: 14, int: 13, wis: 12, cha: 10 }, pool: [15, 14, 13, 12, 10, 8], flexPick: ["str", "con"],
  skills: ["Perception", "Investigation"], bgPick: [], bg: "Cloistered Scholar", mag: {}, multi: [], copts: {}, expertise: [],
  feat: "Mage Slayer", featAbil: null, asi: [{ type: "asi2", a: "int" }, { type: "asi2", a: "int" }, { type: "asi2", a: "int" }],
  name: "Ander Grimward", gear: { armor: "Scale Mail", shield: true, weapons: ["Light Crossbow", "Dagger"], inv: "" },
  hpMode: "avg", play: { hp: 99, thp: 0, slots: {}, pact: 0, hd: 0, dsS: 0, dsF: 0, insp: false, res: {} }, id: "pc_ander_00000001" };

test("bonus razziali: Umano Variante e Tiefling Ferino sostituiscono quelli della razza, le altre sottorazze si sommano", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(a => {
    const flat = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    const sc = d => { const saved = C; C = Object.assign({ method: "array", base: flat, flexPick: [], asi: [], multi: [], level: 1, cls: "Fighter" }, d);
      try { return finalScores(); } finally { C = saved; } };
    const st = partyStats(JSON.parse(JSON.stringify(a)));
    return { ander: sc(a), hpM: st.hpM, init: st.init, dc: st.dc, saves: st.saves,
      human: sc({ race: "Human", sub: null }), variant: sc({ race: "Human", sub: "Variant Human", flexPick: ["dex", "wis"] }),
      feral: sc({ race: "Tiefling", sub: "Feral (Variant)" }), asmodeus: sc({ race: "Tiefling", sub: "Asmodeus" }),
      hill: sc({ race: "Dwarf", sub: "Hill Dwarf" }) };
  }, ANDER);
  expect(r.ander).toEqual({ str: 9, dex: 15, con: 15, int: 19, wis: 12, cha: 10 });
  expect([r.hpM, r.init, r.dc]).toEqual([87, "+2", 16]);
  expect(r.saves).toBe("For -1 · Des +2 · Cos +6 · Int +8 · Sag +1 · Car +0");
  expect(r.human).toEqual({ str: 11, dex: 11, con: 11, int: 11, wis: 11, cha: 11 });
  expect(r.variant).toEqual({ str: 10, dex: 11, con: 10, int: 10, wis: 11, cha: 10 });
  expect(r.feral).toEqual({ str: 10, dex: 12, con: 10, int: 11, wis: 10, cha: 10 });
  expect(r.asmodeus).toEqual({ str: 10, dex: 10, con: 10, int: 11, wis: 10, cha: 12 });
  expect(r.hill).toEqual({ str: 10, dex: 10, con: 12, int: 10, wis: 11, cha: 10 });
});

test("PG salvati prima della correzione: all'apertura delle schede i dati riassuntivi vengono ricalcolati e i PF riportati al massimo", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear());
  const old = { hpM: 99, hpC: 99, init: "+3", dc: 17, lv: 12, name: "Ander Grimward" };
  await setLs(page, { dnd5e_chars: [{ id: ANDER.id, name: ANDER.name, info: "Umano", ts: 1, syncTs: 0, data: ANDER, st: old }] });
  await page.reload(); await page.waitForTimeout(250);
  const it = (await ls(page, "dnd5e_chars"))[0];
  expect([it.st.hpM, it.st.hpC, it.st.init, it.st.dc]).toEqual([87, null, "+2", 16]);
  expect(it.data.play.hp).toBeNull();
  /* una seconda apertura non cambia nulla */
  const before = await page.evaluate(() => localStorage.getItem("dnd5e_chars"));
  await page.reload(); await page.waitForTimeout(250);
  expect(await page.evaluate(() => localStorage.getItem("dnd5e_chars"))).toBe(before);
});
