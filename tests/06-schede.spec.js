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

/* stampa: la disposizione della scheda ufficiale (pagina del PG, dettagli, incantesimi), un solo formato */
const PRINT_PC = { flexPick: [], asi: [], multi: [], copts: {}, expertise: [], bgPick: [], hpMode: "avg", method: "array",
  base: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 }, pool: [15, 14, 13, 12, 10, 8] };
const WIZ = Object.assign({}, PRINT_PC, { name: "Elora", player: "Davide", align: "Neutrale Buono", race: "Elf", sub: "High Elf", cls: "Wizard",
  subclass: "School of Evocation", level: 9, skills: ["Arcana", "History"], bg: "Sage", trait: "Cito i libri.", ideal: "Conoscenza.", bond: "Il maestro.", flaw: "Imprudente.",
  mag: { Wizard: { cants: ["Fire Bolt", "Ray of Frost", "Mage Hand"], spl: ["Magic Missile", "Shield", "Misty Step", "Fireball", "Ice Storm", "Cone of Cold"], sec: [] } },
  asi: [{ type: "asi2", a: "int" }, { type: "asi2", a: "int" }], gear: { armor: "None", shield: false, weapons: ["Quarterstaff", "Dagger"], inv: "Libro degli incantesimi" } });
const FIG = Object.assign({}, PRINT_PC, { name: "Brann", race: "Human", sub: null, cls: "Fighter", subclass: "Battle Master", level: 20, skills: ["Athletics", "Perception"],
  bg: "Soldier", mag: {}, base: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
  copts: { "fstyle@Fighter": ["Defense"], "manv@Fighter": ["Parry", "Riposte", "Trip Attack", "Precision Attack", "Menacing Attack"] },
  gear: { armor: "Plate", shield: true, weapons: ["Longsword", "Javelin"], inv: "" } });
const showPc = (page, pc) => page.evaluate(pc => { C = JSON.parse(JSON.stringify(pc)); buildSheet(); }, pc);

test("stampa: solo la scheda ufficiale, con le pagine al loro posto e il grimorio", async ({ page }) => {
  await open(page, "characters");
  expect(await page.locator("button", { hasText: "Stampa compatta" }).count()).toBe(0);
  await showPc(page, WIZ);
  await page.emulateMedia({ media: "print" });
  const r = await page.evaluate(() => { const vis = sel => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== "none"; };
    const pages = [...document.querySelectorAll("#printSheet .ps-page")];
    const txt = i => pages[i] ? pages[i].textContent : "";
    return { header: vis(".app-header"), sheet: vis("#sheetWrap"), print: vis("#printSheet"), n: pages.length, p1: txt(0), p2: txt(1), p3: txt(2), p4: txt(3),
      saves: [...pages[0].querySelectorAll(".ps-c1r .ps-box")[0].querySelectorAll(".ps-dot.on")].length,
      lv1: [...pages[2].querySelectorAll(".ps-lv")][1].textContent };
  });
  expect(r).toMatchObject({ header: false, sheet: false, print: true, n: 4, saves: 2 });
  for (const t of ["Elora", "Mago 9", "Elfo", "Sapiente", "Davide", "Neutrale Buono", "Cito i libri.", "Massimo dei Punti Ferita", "Bastone Ferrato", "Dardo di Fuoco", "Privilegi"]) expect(r.p1).toContain(t);
  /* pagina 2: i privilegi per esteso; pagina 3: incantesimi per livello con gli slot */
  expect(r.p2).toContain("Aspetto del personaggio");
  expect(r.p2).toMatch(/Recupero Arcano \(liv 1\) — /);
  expect(r.p3).toContain("CD tiro salvezza incantesimi");
  expect(r.lv1).toContain("Dardo Incantato");
  expect(r.lv1).toContain("4");
  /* grimorio: la scheda di ogni incantesimo, per livello */
  expect(r.p4).toContain("Grimorio");
  expect(r.p4).toMatch(/Palla di Fuoco \(Fireball\)1 az · 45 m/);
  expect(r.p4).toContain("Sfera raggio 6 m");
});

test("stampa: la pagina del PG resta una sola anche al 20° livello; senza incantesimi niente terza pagina", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "il numero di pagine del PDF si può misurare solo con Chromium");
  await open(page, "characters");
  const pdfPages = async () => ((await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true })).toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  await page.emulateMedia({ media: "print" });
  await showPc(page, FIG);
  expect(await page.locator("#printSheet .ps-page").count()).toBe(2);
  expect(await pdfPages()).toBe(2);
  /* le risorse di classe non compaiono due volte tra i privilegi della prima pagina */
  const feats = await page.locator("#printSheet .ps-feats").textContent();
  expect(feats.match(/Indomito/g).length).toBe(1);
  await showPc(page, WIZ);
  expect(await pdfPages()).toBe(4);   /* PG, dettagli, incantesimi, grimorio */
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

test("caratteristiche: un valore dell'array assegnato sparisce dagli altri elenchi; i bonus a scelta non si ripetono", async ({ page }) => {
  await open(page, "characters");
  await page.evaluate(() => { startWizard(); C.race = "Half-Elf"; C.cls = "Bard"; setMethod("array"); step = 2; renderStep(); });
  const opts = () => page.evaluate(() => [...document.querySelectorAll(".abil-grid select")].map(s => [...s.options].map(o => o.value).filter(v => v !== "0").map(Number)));
  expect((await opts())[0]).toEqual([15, 14, 13, 12, 10, 8]);
  await page.locator(".abil-grid select").nth(5).selectOption("15");          // Carisma 15
  let o = await opts();
  expect(o[5]).toContain(15);                                                  // resta nel suo elenco
  for (const i of [0, 1, 2, 3, 4]) expect(o[i]).not.toContain(15);              // sparisce dagli altri
  expect(await page.locator(".counter", { hasText: "Valori ancora da assegnare" }).textContent()).toContain("14, 13, 12, 10, 8");
  await page.locator(".abil-grid select").nth(5).selectOption("0");           // tolto: torna disponibile
  expect((await opts())[0]).toContain(15);
  /* mezzelfo: due +1 a scelta su caratteristiche diverse */
  await page.locator(".flexrow select").nth(0).selectOption("str");
  const flex2 = await page.evaluate(() => [...document.querySelectorAll(".flexrow select")[1].options].map(x => x.value));
  expect(flex2).not.toContain("str");
  expect(flex2).toContain("dex");
});
