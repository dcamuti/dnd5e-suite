// Prossima sessione nel Diario: scene e collegamenti, scaletta nella barra durante la sessione, riepilogo e voci che restano.
const { test, expect, open, TRAP, xss } = require("./helpers");

async function seed(page) {
  await open(page, "journal");
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("dnd5e_diary", JSON.stringify({ sessions: [], npcs: [], places: [], hooks: [{ id: "h1", text: "Il medaglione rubato", done: false }] }));
    localStorage.setItem("dnd5e_puzzles", JSON.stringify([{ id: "pz_1", name: "La porta delle rune", tipo: "Rune" }]));
  });
  await open(page, "maps");
  await page.evaluate(() => { openMap(blankMap("Cripta del Barone", 10, 8)); saveNow() });
  await open(page, "journal");
}

test("prossima sessione: scene e collegamenti, scaletta dalla barra in sessione, alla chiusura restano le voci non fatte", async ({ page }) => {
  await seed(page);
  /* una scena scritta a mano: il testo resta testo */
  await page.locator("#prossima .btn", { hasText: "Aggiungi scena" }).click();
  await page.locator("#planList .pl-row input[type=text]").fill(TRAP);
  /* collegamenti scelti tra gli elementi della campagna, con il filtro */
  await page.evaluate(() => { window.__uiManual = true });
  await page.locator("#prossima .btn", { hasText: "Collega dalla campagna" }).click();
  const ov = page.locator(".ui-ov");
  for (const t of ["Cripta del Barone", "La porta delle rune", "Il medaglione rubato"]) await expect(ov.locator(".pl-pick")).toContainText(t);
  await ov.locator(".pl-q").fill("cripta");
  await expect(ov.locator(".pl-pick .pl-it:visible")).toHaveCount(1);
  await ov.locator(".pl-pick .pl-it", { hasText: "Cripta del Barone" }).locator("input").check();
  await ov.locator(".pl-q").fill("");
  await ov.locator(".pl-pick .pl-it", { hasText: "Il medaglione rubato" }).locator("input").check();
  await ov.locator(".ui-btns .btn", { hasText: "Aggiungi" }).click();
  await expect(page.locator("#planList .pl-row")).toHaveCount(3);
  await expect(page.locator("#planList")).toContainText("Cripta del Barone");
  /* fuori sessione la barra non mostra la scaletta */
  await expect(page.locator("#snPlan")).toBeHidden();
  await page.evaluate(() => { window.__uiManual = false });
  await page.locator("#sessLive .btn", { hasText: "Inizia la sessione" }).click();
  await expect(page.locator("#snPlan .pl-n")).toHaveText("0/3");
  /* da un'altra pagina: si spunta la scena e si apre la mappa, che viene segnata come fatta */
  await open(page, "encounters");
  await expect(page.locator("#snPlan .pl-n")).toHaveText("0/3");
  await page.evaluate(() => { window.__uiManual = true });
  await page.locator("#snPlan").click();
  await expect(ov.locator(".pl-it")).toHaveCount(3);
  expect(await xss(page)).toEqual({ script: 0, markup: 0 });
  await ov.locator(".pl-it").first().locator("input").check();
  await expect(page.locator("#snPlan .pl-n")).toHaveText("1/3");
  await ov.locator(".pl-it", { hasText: "Cripta del Barone" }).locator(".btn", { hasText: "Apri" }).click();
  await page.waitForURL(/maps\/index\.html/);
  await expect(page.locator("#snPlan .pl-n")).toHaveText("2/3");
  expect(await page.evaluate(() => M.name)).toBe("Cripta del Barone");
  /* chiusura: il riepilogo elenca la scaletta, nel Diario resta solo l'aggancio */
  await open(page, "journal");
  await page.evaluate(() => { window.__uiManual = true });
  await page.locator("#sessLive .btn", { hasText: "Chiudi la sessione" }).click();
  const txt = await page.locator("#sessRecapTa").inputValue();
  expect(txt).toContain("Dalla scaletta:\n✓ ");
  expect(txt).toContain("✓ Cripta del Barone (Mappe)");
  expect(txt).toContain("Resta per la prossima volta:\n• Il medaglione rubato (Diario)");
  await page.locator(".ui-ov .btn", { hasText: "Salva nel Diario" }).click();
  await expect(page.locator("#planList .pl-row")).toHaveCount(1);
  await expect(page.locator("#planList")).toContainText("Il medaglione rubato");
  await expect(page.locator("#snPlan")).toBeHidden();
  const next = await page.evaluate(() => JSON.parse(localStorage.getItem("dnd5e_diary")).next.items);
  expect(next.map(x => [x.title, x.done])).toEqual([["Il medaglione rubato", false]]);
  expect(await xss(page)).toEqual({ script: 0, markup: 0 });
});

test("prossima sessione: un elemento sparito resta come «non più presente», le voci non valide vengono scartate; #prossima porta al pannello", async ({ page }) => {
  await open(page, "encounters");   // un'altra pagina: l'arrivo con #prossima deve essere un caricamento vero
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem("dnd5e_diary", JSON.stringify({ sessions: [], npcs: [], places: [], hooks: [], next: { items: [
      { id: "pln_a", k: "link", grp: "Mappe", title: "Mappa sparita", sub: "", u: "maps/index.html#open=nope", done: false },
      { id: "pln_b", k: "link", grp: "Mappe", title: "Trappola", sub: "", u: "javascript:alert(1)", done: false },
      { id: "x'y", k: "scene", text: "Id non valido", done: false },
    ] } }));
  });
  await open(page, "journal", "#prossima");
  await expect(page.locator("#planList .pl-row")).toHaveCount(1);
  await expect(page.locator("#planList .pl-row")).toContainText("non più presente");
  await expect(page.locator("#planList .pl-row .btn", { hasText: "Apri" })).toHaveCount(0);
  await expect(page.locator("#prossima")).toBeInViewport();
  expect(await page.evaluate(() => location.hash)).toBe("");
});
