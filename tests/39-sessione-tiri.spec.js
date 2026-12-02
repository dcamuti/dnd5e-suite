// Tiri del master sulla TV (Incontri) e sessione in corso con riepilogo (Diario).
const { test, expect, open } = require("./helpers");

test("Incontri: con «Sulla TV» acceso i tiri compaiono nella vista giocatori, spento no", async ({ page, context }) => {
  await open(page, "maps"); const id = await page.evaluate(() => { saveNow(); return M.id });
  const tv = await context.newPage(); await tv.goto("/maps/index.html#view=" + id); await tv.waitForTimeout(600);
  await open(page, "encounters");
  await page.evaluate(() => rollAtk("Spadone del cavaliere", 5));
  await page.waitForTimeout(400);
  await expect(tv.locator(".pv-roll")).toHaveCount(0);
  await page.evaluate(() => { $("dbar").style.display = "flex" });
  await page.click("#tvRollBtn");
  await expect(page.locator("#tvRollBtn")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => rollAtk("Spadone del cavaliere", 5));
  await expect(tv.locator(".pv-roll")).toHaveCount(1);
  await expect(tv.locator(".pv-roll")).toContainText("Spadone del cavaliere");
  await page.evaluate(() => rollDmgX("Spadone", "2d6+3"));
  await expect(tv.locator(".pv-roll").first()).toContainText("Spadone (danni)");
  /* riaprendo la pagina l'interruttore è di nuovo spento */
  await page.reload(); await page.waitForTimeout(400);
  expect(await page.evaluate(() => TV_ROLLS)).toBe(false);
});

test("sessione: inizia dal Diario, annota mappe, combattimenti e tiri memorabili, alla chiusura propone il riepilogo", async ({ page, context }) => {
  await open(page, "journal");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("dnd5e_diary", JSON.stringify({ sessions: [], npcs: [{ id: "n1", name: "Vecchio Mago" }], places: [], hooks: [{ id: "h1", text: "Il medaglione rubato", done: false }] })) });
  await page.reload(); await page.waitForTimeout(400);
  await page.locator("#sessLive .btn", { hasText: "Inizia la sessione" }).click();
  await expect(page.locator("#sessLive")).toContainText("Sessione in corso");
  const sid = await page.evaluate(() => sessGet().live.id);
  expect(await page.evaluate(() => DIA.sessions[0].id)).toBe(sid);
  /* altre pagine annotano */
  const other = await context.newPage();
  await other.goto("/maps/index.html"); await other.waitForTimeout(400);
  await other.evaluate(() => { openMap(blankMap("Cripta", 10, 8)); saveNow(); openMap(blankMap("Torre", 10, 8)); saveNow() });
  await other.goto("/encounters/index.html"); await other.waitForTimeout(400);
  await other.evaluate(() => { sessNote("combat", "3 round · sconfitti: 2× Goblin · 100 PE (50 a testa)"); tavRoll({ who: "Aria", l: "Furtività", d: "(20)+6", tot: 26, nat: 20 }); tavRoll({ who: "Bruno", l: "Percezione", d: "(9)+2", tot: 11, nat: 9 }) });
  /* 5: anche la mappa che la pagina delle Mappe apre all'avvio (è quella che vede la TV) */
  await expect(page.locator("#sessLive")).toContainText("5 eventi annotati");
  /* novità nel Diario durante la serata */
  await page.evaluate(() => { DIA.npcs.push({ id: "n2", name: "Capitano Rhea" }); DIA.hooks.push({ id: "h2", text: "La mappa del contrabbandiere", done: false }); DIA.hooks[0].done = true; save(); render() });
  await page.evaluate(() => { window.__uiManual = true });   // la finestra del riepilogo la gestisce il test
  await page.locator("#sessLive .btn", { hasText: "Chiudi la sessione" }).click();
  const ta = page.locator("#sessRecapTa");
  await expect(ta).toBeVisible();
  const txt = await ta.inputValue();
  for (const s of ["Riepilogo della sessione", "Cripta → Torre", "2× Goblin · 100 PE", "Aria · Furtività: 20 naturale", "Nuovi PNG: Capitano Rhea", "Nuovi agganci:\n• La mappa del contrabbandiere", "Agganci risolti:\n• Il medaglione rubato"])
    expect(txt).toContain(s);
  expect(txt).not.toContain("Percezione");      // tiro qualunque: non è memorabile
  expect(txt).not.toContain("Vecchio Mago");    // c'era già
  await ta.fill(txt + "\nNota del master: ottima serata.");
  await page.locator(".ui-ov .btn", { hasText: "Salva nel Diario" }).click();
  await expect(page.locator("#sessLive")).toContainText("Inizia la sessione");
  const sess = await page.evaluate(id => JSON.parse(localStorage.getItem("dnd5e_diary")).sessions.find(s => s.id === id).text, sid);
  expect(sess).toContain("Cripta → Torre"); expect(sess).toContain("ottima serata");
  expect(await page.evaluate(() => localStorage.getItem("dnd5e_sess"))).toBe(null);
  /* fuori sessione nulla viene annotato */
  await page.evaluate(() => sessNote("map", "Altrove"));
  expect(await page.evaluate(() => localStorage.getItem("dnd5e_sess"))).toBe(null);
});
