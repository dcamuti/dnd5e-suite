// Schede PG su telefono: sezioni a schede, controlli grandi, creazione guidata compatta. Il desktop non cambia.
const { test, expect, open } = require("./helpers");

const PHONE = { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.6 };
const PC = { name: "Elora", race: "Elf", sub: "High Elf", cls: "Wizard", subclass: "School of Evocation", level: 9, method: "array",
  base: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 }, pool: [15, 14, 13, 12, 10, 8], flexPick: [], skills: ["Arcana", "History"], bgPick: [],
  bg: "Sage", mag: { Wizard: { cants: ["Fire Bolt", "Ray of Frost"], spl: ["Magic Missile", "Shield", "Fireball"], sec: [] } }, multi: [], copts: {},
  expertise: [], asi: [{ type: "asi2", a: "int" }, { type: "asi2", a: "int" }], gear: { armor: "None", shield: false, weapons: ["Quarterstaff", "Dagger"], inv: "" }, hpMode: "avg" };
const show = (page, pc) => page.evaluate(pc => { C = JSON.parse(JSON.stringify(pc)); SH_TAB = "cmb"; buildSheet(); }, pc);
/* testi visibili sotto i 13 px e controlli sotto la misura indicata, fuori dall'intestazione comune della suite */
const audit = (page, root, minSize) => page.evaluate(([root, minSize]) => {
  const vis = e => e.offsetParent && getComputedStyle(e).visibility !== "hidden";
  const small = [], tiny = [];
  document.querySelectorAll(root + " *").forEach(e => {
    if (!vis(e) || ![...e.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) return;
    if (parseFloat(getComputedStyle(e).fontSize) < 12.9) small.push(e.textContent.trim().slice(0, 20)) });
  document.querySelectorAll(root + " .pm-btn," + root + " .btn," + root + " .sh-tab," + root + " .cond-tgl," + root + " .info-btn").forEach(e => {
    if (!vis(e)) return; const r = e.getBoundingClientRect(); if (r.height < minSize - .5 || r.width < minSize - .5) tiny.push(e.textContent.trim().slice(0, 20) + " " + Math.round(r.width) + "×" + Math.round(r.height)) });
  return { small, tiny, wide: document.documentElement.scrollWidth > document.documentElement.clientWidth };
}, [root, minSize]);

test.describe("telefono", () => {
  test.use(PHONE);

  test("scheda: numeri compatti, una sezione alla volta, azioni secondarie nel menu", async ({ page }) => {
    await open(page, "characters"); await show(page, PC);
    const visible = sel => page.evaluate(s => [...document.querySelectorAll(s)].filter(e => e.offsetParent).length, sel);
    /* caratteristiche in griglia 3×2 */
    const tops = await page.evaluate(() => [...document.querySelectorAll(".sh-abil .box")].map(b => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(2);
    /* sezioni: Combattimento all'inizio, poi Incantesimi */
    expect(await visible("#sheet .sh-tab")).toBe(4);
    expect(await page.locator("#sheet h3", { hasText: "Tiri Salvezza" }).isVisible()).toBe(true);
    expect(await page.locator("#sheet .sh-spells").isVisible()).toBe(false);
    await page.locator(".sh-tab", { hasText: "Incantesimi" }).click();
    expect(await page.locator("#sheet .sh-spells").isVisible()).toBe(true);
    expect(await page.locator("#sheet h3", { hasText: "Tiri Salvezza" }).isVisible()).toBe(false);
    /* la sezione scelta resta dopo un nuovo disegno della scheda */
    await page.evaluate(() => buildSheet());
    expect(await page.locator("#sheet .sh-spells").isVisible()).toBe(true);
    /* barra: Modalità gioco e Salva in vista, il resto nel menu */
    expect(await page.locator(".sheetbar > .sb-sec").first().isVisible()).toBe(false);
    await page.locator(".sheetbar .sb-more > .btn").click();
    expect(await page.locator(".sb-more .mi-it", { hasText: "Esporta JSON" }).isVisible()).toBe(true);
    const a = await audit(page, "#sheetWrap", 40);
    expect(a).toEqual({ small: [], tiny: [], wide: false });
  });

  test("modalità gioco: pulsanti da 40 px, caselle da 32, condizioni comprimibili", async ({ page }) => {
    await open(page, "characters"); await show(page, PC);
    await page.evaluate(() => { togglePlay(); });
    const a = await audit(page, "#sheetWrap", 40);
    expect(a).toEqual({ small: [], tiny: [], wide: false });
    const pips = await page.evaluate(() => [...document.querySelectorAll("#sheet .pip")].filter(e => e.offsetParent).map(e => Math.min(e.offsetWidth, e.offsetHeight)));
    expect(Math.min(...pips)).toBeGreaterThanOrEqual(32);
    /* condizioni: chiuse mostrano solo quelle attive */
    const chips = () => page.evaluate(() => [...document.querySelectorAll(".cond-chip")].filter(e => e.offsetParent).length);
    expect(await chips()).toBe(0);
    await page.locator(".cond-tgl").click();
    expect(await chips()).toBeGreaterThan(10);
    await page.locator(".cond-chip", { hasText: "Prono" }).click();
    expect(await page.locator(".cond-tgl").textContent()).toContain("Condizioni (1)");
    await page.locator(".cond-tgl").click();
    expect(await chips()).toBe(1);
  });

  test("creazione guidata: tappe su una riga, comandi in basso, elenchi senza scorrimento interno", async ({ page }) => {
    await open(page, "characters");
    await page.evaluate(() => { startWizard(); C.race = "Elf"; C.sub = "High Elf"; C.cls = "Wizard"; C.level = 5; setMethod("array"); step = 4; renderStep(); });
    const tops = await page.evaluate(() => [...document.querySelectorAll("#wizardNav .wstep")].map(b => Math.round(b.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".wizfoot")).position)).toBe("sticky");
    expect(await page.evaluate(() => [...document.querySelectorAll(".spell-cols")].every(e => getComputedStyle(e).overflowY === "visible"))).toBe(true);
    const a = await audit(page, "#wizardView", 40);
    expect(a.small).toEqual([]); expect(a.wide).toBe(false);
    expect(a.tiny.filter(t => !/^\s*$/.test(t))).toEqual([]);
  });
});

test("desktop: la scheda a pagine come la stampa, pulsanti della barra al loro posto", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "characters"); await show(page, PC);
  expect(await page.locator("#sheet .sh-tabs").count()).toBe(0);
  /* pagine: scheda, dettagli, incantesimi, grimorio e profilo di combattimento */
  const titles = await page.locator("#sheet .ps-page .ps-title").allTextContents();
  expect(titles).toEqual(["Scheda del personaggio", "Dettagli del personaggio", "Incantesimi", "Grimorio", "Profilo di combattimento"]);
  await expect(page.locator("#sheet .ps-p1 .ps-lab", { hasText: "Tiri salvezza" })).toBeVisible();
  /* barra: Scheda / Gioco, Modifica e Salva in vista; esporta, stampa e rigenera nel menu ⋯ */
  expect(await page.locator(".sheetbar > .sb-sec", { hasText: "Modifica e sali di livello" }).isVisible()).toBe(true);
  await page.locator(".sheetbar .sb-more > .btn").click();
  expect(await page.locator(".sb-more .mi-it", { hasText: "Esporta JSON" }).isVisible()).toBe(true);
  expect(await page.locator(".sb-more .mi-it", { hasText: "Modifica e sali di livello" }).isVisible()).toBe(false);
  await page.keyboard.press("Escape");
  await page.click("#playBtn"); await expect(page.locator("#playBtn")).toHaveClass(/on/); await expect(page.locator("#viewBtn")).not.toHaveClass(/on/);
});

test("desktop: dettagli compilabili, salvati con il PG e stampati; in Gioco PF e tiri dalla scheda", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await open(page, "characters"); await show(page, PC);
  const p2 = page.locator("#sheet .ps-p2");
  await p2.locator('input[aria-label="Età"]').fill("112");
  await p2.locator('textarea[aria-label="Storia del personaggio"]').fill("Cresciuta tra i libri.\nCerca un tomo <perduto>.");
  await page.locator('#sheet .ps-coins input[aria-label="Monete MO"]').fill("35");
  expect(await page.evaluate(() => C.det)).toEqual({ age: "112", story: "Cresciuta tra i libri.\nCerca un tomo <perduto>.", mo: "35" });
  const pr = await page.evaluate(() => printSheetBuild());
  expect(pr).toContain("Cerca un tomo &lt;perduto&gt;.");
  expect(pr).toContain("Cresciuta tra i libri.<br>");
  expect(pr).not.toContain("<textarea"); expect(pr).not.toContain("<input");
  /* campi sconosciuti o non di testo scartati all'importazione */
  expect(await page.evaluate(() => { C.det = { age: 5, hair: "rossi", evil: "x" }; sanitizeChar(); return C.det })).toEqual({ hair: "rossi" });
  await page.click("#playBtn");
  const hp = page.locator("#sheet .ps-p1 .ps-hpcur").first();
  await expect(hp.locator("b")).toHaveText(/^(\d+)\/\1$/);
  const max = +(await hp.locator("b").textContent()).split("/")[1];
  await hp.locator(".pm-btn", { hasText: "-5" }).click();
  await expect(page.locator("#sheet .ps-p1 .ps-hpcur").first().locator("b")).toHaveText(`${max - 5}/${max}`);
  await page.locator("#sheet .ps-p1 .ps-row", { hasText: "Arcano" }).click();
  await expect(page.locator("#diceLog")).toContainText("Arcano");
  await page.locator("#sheet .ps-play .cond-chip", { hasText: "Prono" }).click();
  await expect(page.locator("#sheet .ps-play .cond-chip.on")).toHaveText("Prono");
});
