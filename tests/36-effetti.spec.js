// Effetti animati delle aree e atmosfera della scena (solo nella vista giocatori).
const { test, expect, open } = require("./helpers");

async function setup(page) {
  await open(page, "maps");
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  return page.evaluate(() => {
    if (!M) newMap(); const fl = CH[M.palette.findIndex(p => p.k === "floor")];
    for (let y = 0; y < 14; y++) for (let x = 0; x < 24; x++) setCell(x, y, fl); buildStage();
    M.areas.push({ id: "fuoco", shape: "circle", x: 6, y: 7, n: 3, color: "#e2572b", label: "Palla di fuoco" },
      { id: "neutra", shape: "circle", x: 16, y: 7, n: 2, color: "#d8c7a6", label: "Zona" });
    renderObjs(); saveNow(); setTool("mapset"); return M.id;
  });
}

test("atmosfera: si sceglie dal pannello Mappa, l'editor la indica ferma, resta nei dati e arriva ai telefoni", async ({ page }) => {
  await setup(page);
  await page.selectOption("#mAtmo", "snow");
  expect(await page.evaluate(() => M.atmo)).toBe("snow");
  await expect(page.locator("#atmoBadge")).toBeVisible();
  await expect(page.locator("#atmoBadge")).toContainText("Neve");
  expect(await page.evaluate(() => FX.raf)).toBe(0);   // nessuna animazione nell'editor
  expect(await page.evaluate(() => [normalizeMap(JSON.parse(JSON.stringify(M))).atmo, normalizeMap(Object.assign(JSON.parse(JSON.stringify(M)), { atmo: "lava" })).atmo,
    tavMapFor(M, { pc: {}, npc: {}, hb: {}, dv: {} }).atmo])).toEqual(["snow", undefined, "snow"]);
  await page.selectOption("#mAtmo", "");
  await expect(page.locator("#atmoBadge")).toBeHidden();
});

test("vista giocatori: le aree colorate si animano, la neutra no; l'animazione si spegne dal pannello; sui telefoni meno particelle", async ({ page, context }) => {
  const id = await setup(page);
  await page.evaluate(() => { M.atmo = "rain"; saveNow() });
  const pv = await context.newPage(); await pv.setViewportSize({ width: 1000, height: 600 });
  await pv.goto("/maps/index.html#view=" + id); await pv.waitForTimeout(900);
  const st = () => pv.evaluate(() => ({ fuoco: (FX.parts.fuoco || []).length, neutra: (FX.parts.neutra || []).length, rain: FX.atmo.length, raf: !!FX.raf }));
  const a = await st();
  expect(a.fuoco).toBeGreaterThan(20); expect(a.neutra).toBe(0); expect(a.rain).toBeGreaterThan(50); expect(a.raf).toBe(true);
  /* le braci si muovono */
  const y0 = await pv.evaluate(() => FX.parts.fuoco.map(p => p.y).join()); await pv.waitForTimeout(200);
  expect(await pv.evaluate(() => FX.parts.fuoco.map(p => p.y).join())).not.toBe(y0);
  /* spenta dal pannello dell'area */
  await page.evaluate(() => { SEL = "fuoco"; renderSel() });
  await page.locator("#selBox label.chk", { hasText: "Animata" }).locator("input").uncheck();
  expect(await page.evaluate(() => M.areas.find(a => a.id === "fuoco").anim)).toBe(false);
  await page.evaluate(() => saveNow());
  await expect.poll(() => pv.evaluate(() => (FX.parts.fuoco || []).length)).toBe(0);
  /* telefono del tavolo: meno particelle */
  const ph = await context.newPage(); await ph.setViewportSize({ width: 1000, height: 600 });
  await ph.goto("/maps/index.html#view=" + id + "&lan=1"); await ph.waitForTimeout(900);
  const r = await ph.evaluate(() => FX.atmo.length);
  expect(r).toBeLessThan(a.rain * .6);
});

test.describe("con «riduci il movimento»", () => {
  test.use({ reducedMotion: "reduce" });
  test("vista giocatori: un fotogramma fermo, nessun ciclo", async ({ page, context }) => {
    const id = await setup(page);
    await page.evaluate(() => { M.atmo = "embers"; saveNow() });
    const pv = await context.newPage(); await pv.goto("/maps/index.html#view=" + id); await pv.waitForTimeout(800);
    expect(await pv.evaluate(() => [FX.still.matches, !!FX.raf, FX.atmo.length > 0, (FX.parts.fuoco || []).length > 0])).toEqual([true, false, true, true]);
    const y0 = await pv.evaluate(() => FX.atmo.map(p => p.y).join()); await pv.waitForTimeout(300);
    expect(await pv.evaluate(() => FX.atmo.map(p => p.y).join())).toBe(y0);
  });
});
