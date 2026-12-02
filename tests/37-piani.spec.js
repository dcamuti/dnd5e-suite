// Piani collegati: scale e portali tra mappe, passaggio rapido, PG trasferiti con conferma, menu dei piani.
const { test, expect, open } = require("./helpers");

/* due mappe 10×8 di pavimento con muri intorno: «Piano terra» con scale in (5,4), «Sotterraneo» con scale in (2,2) */
async function setup(page) {
  await open(page, "maps");
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  return page.evaluate(() => {
    const build = name => { openMap(blankMap(name, 10, 8)); M.name = name; const fl = CH[M.palette.findIndex(p => p.k === "floor")], wl = CH[M.palette.findIndex(p => p.k === "wall")];
      for (let y = 0; y < 8; y++) for (let x = 0; x < 10; x++) setCell(x, y, (x === 0 || y === 0 || x === 9 || y === 7) ? wl : fl); buildStage(); };
    const stairs = PALETTE_ITEMS.flatMap(g => g[1]).find(i => i[1] === "stairs"), tok = PALETTE_ITEMS.flatMap(g => g[1]).find(i => i[0] === "token");
    build("Sotterraneo"); addObject(stairs, 2, 2); const down = { map: M.id, st: M.objects.at(-1).id }; saveNow();
    build("Piano terra"); addObject(stairs, 5, 4); const up = { map: M.id, st: M.objects.at(-1).id };
    addObject(tok, 2, 4); const a = M.objects.at(-1); a.label = "Ayla"; a.ref = { t: "pc", id: "c1" };
    addObject(tok, 2, 5); const b = M.objects.at(-1); b.label = "Bram"; b.ref = { t: "pc", id: "c2" };
    addObject(tok, 7, 2); M.objects.at(-1).label = "Orco";
    renderObjs(); saveNow(); return { up, down, a: a.id, b: b.id };
  });
}

test("collegamento dal pannello, ritorno, menu dei piani e doppio clic per passare", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(id => { SEL = id; renderSel() }, ids.up.st);
  await page.selectOption("#sLinkM", ids.down.map);
  await page.selectOption("#sLinkO", ids.down.st);
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).link, ids.up.st)).toEqual({ m: ids.down.map, o: ids.down.st });
  await page.locator("#selBox .btn", { hasText: "Collega anche il ritorno" }).click();
  expect(await page.evaluate(d => mapsAll().find(m => m.id === d.map).objects.find(o => o.id === d.st).link, ids.down)).toEqual({ m: ids.up.map, o: ids.up.st });
  /* menu dei piani */
  await expect(page.locator("#floorBar")).toBeVisible();
  expect(await page.locator("#floorSel option").allTextContents()).toEqual(["Piano terra", "Sotterraneo"]);
  /* doppio clic sulle scale: si apre il sotterraneo */
  await page.locator(`#objs .obj[data-id="${ids.up.st}"]`).dblclick();
  expect(await page.evaluate(() => M.name)).toBe("Sotterraneo");
  await expect(page.locator("#floorSel")).toHaveValue(ids.down.map);
  await page.selectOption("#floorSel", ids.up.map);
  expect(await page.evaluate(() => M.name)).toBe("Piano terra");
  /* i dati salvati conservano il collegamento */
  expect(await page.evaluate(() => normalizeMap(JSON.parse(JSON.stringify(M))).objects.find(o => o.link).link.m)).toBe(ids.down.map);
});

test("PG lasciato sulle scale: conferma; «Resta qui» non fa nulla, «Porta tutto il gruppo» trasferisce i PG accanto all'arrivo", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(i => { const s = M.objects.find(o => o.id === i.up.st); s.link = { m: i.down.map, o: i.down.st }; saveNow(); renderObjs() }, ids);
  const drag = async (id, x, y) => { const el = page.locator(`#objs .obj[data-id="${id}"]`); const b = await el.boundingBox(), st = await page.locator("#stage").boundingBox(), z = await page.evaluate(() => VIEW.z);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(st.x + (x + .5) * 32 * z, st.y + (y + .5) * 32 * z, { steps: 6 }); await page.mouse.up(); };
  await drag(ids.a, 5, 4);
  await expect(page.locator("#linkAsk")).toContainText("Sotterraneo");
  await page.locator("#linkAsk .btn", { hasText: "Resta qui" }).click();
  await expect(page.locator("#linkAsk")).toHaveCount(0);
  expect(await page.evaluate(() => M.name)).toBe("Piano terra");
  /* il mostro sulle scale non chiede nulla */
  await page.evaluate(() => { const o = M.objects.find(x => x.label === "Orco"); o.x = 4; o.y = 4; renderObjs() });
  await drag(ids.a, 4, 3); await drag(ids.a, 5, 4);
  await page.locator("#linkAsk .btn", { hasText: "Porta tutto il gruppo" }).click();
  expect(await page.evaluate(() => M.name)).toBe("Sotterraneo");
  const here = await page.evaluate(() => M.objects.filter(o => o.type === "token").map(o => [o.label, o.x, o.y]));
  expect(here.map(h => h[0]).sort()).toEqual(["Ayla", "Bram"]);
  for (const [, x, y] of here) expect(Math.max(Math.abs(x - 2), Math.abs(y - 2))).toBeLessThanOrEqual(1);
  expect(new Set(here.map(h => h[1] + "," + h[2])).size).toBe(2);
  const left = await page.evaluate(m => mapsAll().find(x => x.id === m).objects.filter(o => o.type === "token").map(o => o.label), ids.up.map);
  expect(left).toEqual(["Orco"]);
});
