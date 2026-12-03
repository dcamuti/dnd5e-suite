// Esplorazione: porte con stato e nebbia che si apre muovendo i PG.
const { test, expect, open } = require("./helpers");

/* due stanze 5×5 (x 1–5 e 7–11, y 1–5) separate da un muro in x=6 con una porta in (6,3); muri intorno; mappa 24×14 */
async function setup(page) {
  await open(page, "maps");
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await page.waitForTimeout(300);
  return page.evaluate(() => {
    if (!M) newMap();
    const fl = CH[M.palette.findIndex(p => p.k === "floor")], wl = CH[M.palette.findIndex(p => p.k === "wall")];
    for (let y = 0; y <= 6; y++) for (let x = 0; x <= 12; x++) setCell(x, y, (x === 0 || x === 6 || x === 12 || y === 0 || y === 6) ? wl : fl);
    buildStage();
    const all = PALETTE_ITEMS.flatMap(g => g[1]);
    const door = all.find(i => i[0] === "door" && i[1] === "wooden-door"), tok = all.find(i => i[0] === "token");
    addObject(door, 6, 3); const d = M.objects[M.objects.length - 1];
    addObject(tok, 2, 3); const pc = M.objects[M.objects.length - 1]; pc.ref = { t: "pc", id: "pc1" }; pc.label = "Ayla";
    addObject(tok, 3, 1); const mo = M.objects[M.objects.length - 1]; mo.label = "Orco";
    setFogOn(true); renderObjs(); renderFogUI(); saveNow();
    return { door: d.id, pc: pc.id, mo: mo.id };
  });
}
const shown = (page, x, y) => page.evaluate(([x, y]) => fogShown(x, y), [x, y]);

test("porte: stato nel pannello e col doppio clic, icona aperta anche per i giocatori, la chiusa a chiave non si apre col doppio clic", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(id => { SEL = id; renderSel(); }, ids.door);
  await expect(page.locator(".door-seg .btn.on")).toHaveText("Chiusa");
  const door = page.locator(`#objs .obj[data-id="${ids.door}"]`);
  await door.dblclick();
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).door, ids.door)).toBe("open");
  await expect(door).toHaveClass(/door-open/);
  expect(await page.evaluate(id => objIconName(M.objects.find(o => o.id === id)), ids.door)).toBe("door-open");
  await page.locator(".door-seg .btn", { hasText: "Chiusa a chiave" }).click();
  await expect(page.locator(`#objs .obj[data-id="${ids.door}"]`)).toHaveClass(/door-locked/);
  await page.locator(`#objs .obj[data-id="${ids.door}"]`).dblclick();
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).door, ids.door)).toBe("locked");
  await expect(page.locator("#toast")).toContainText("chiusa a chiave");
  /* lo stato resta dopo il salvataggio e arriva nei dati della vista giocatori */
  await page.evaluate(() => saveNow()); await page.reload(); await page.waitForTimeout(400);
  expect(await page.evaluate(id => { openMap && 0; return (M.objects.find(o => o.id === id) || {}).door }, ids.door)).toBe("locked");
  expect(await page.evaluate(() => normalizeMap(JSON.parse(JSON.stringify(M))).objects.find(o => o.type === "door").door)).toBe("locked");
  /* e arriva ai telefoni del tavolo */
  expect(await page.evaluate(() => { fogAll(true); return tavMapFor(M, { pc: {}, npc: {}, hb: {} }).objects.find(o => o.type === "door").door })).toBe("locked");
});

test("rivela stanza: la porta chiusa ferma, quella aperta lascia passare", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(() => fogRoom({ x: 2, y: 2 }));
  expect(await shown(page, 6, 3)).toBe(true);   // la porta si vede
  expect(await shown(page, 8, 3)).toBe(false);  // la stanza oltre no
  await page.evaluate(() => fogAll(false));
  await page.evaluate(id => setDoor("open", id), ids.door);
  await page.evaluate(() => fogRoom({ x: 2, y: 2 }));
  expect(await shown(page, 8, 3)).toBe(true);
});

test("nebbia automatica: muovere il PG rivela la stanza, il mostro no; aprendo la porta col PG vicino si rivela oltre", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(() => setTool("fog")); await page.check("#fogAuto");
  /* attivandola, si rivela subito la stanza dei PG */
  expect(await shown(page, 4, 4)).toBe(true); expect(await shown(page, 9, 3)).toBe(false);
  await page.evaluate(() => fogAll(false));
  /* il mostro trascinato non rivela nulla */
  const drag = async (id, x, y) => { const el = page.locator(`#objs .obj[data-id="${id}"]`); const b = await el.boundingBox();
    const z = await page.evaluate(() => VIEW.z), cell = 32 * z, st = await page.locator("#stage").boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    await page.mouse.move(st.x + (x + .5) * cell, st.y + (y + .5) * cell, { steps: 6 }); await page.mouse.up(); };
  await drag(ids.mo, 4, 1);
  expect(await page.evaluate(() => M.fog.shown.some(r => r.includes("1")))).toBe(false);
  await drag(ids.pc, 3, 3);
  expect(await shown(page, 1, 1)).toBe(true); expect(await shown(page, 5, 5)).toBe(true); expect(await shown(page, 9, 3)).toBe(false);
  /* porta aperta: il PG vede questo lato, quindi si rivela la stanza oltre */
  await page.evaluate(id => setDoor("open", id), ids.door);
  expect(await shown(page, 9, 3)).toBe(true); expect(await shown(page, 11, 5)).toBe(true);
});

test("nebbia automatica: niente oltre 60 ft, e nulla se nessun PG vede la porta", async ({ page }) => {
  const ids = await setup(page);
  await page.evaluate(() => { const fl = CH[M.palette.findIndex(p => p.k === "floor")]; for (let y = 8; y < 14; y++) for (let x = 0; x < 24; x++) setCell(x, y, fl); buildStage(); });
  /* PG in un campo aperto in basso: si rivela un cerchio di 12 caselle, non tutto */
  await page.evaluate(id => { const o = M.objects.find(o => o.id === id); o.x = 1; o.y = 11; }, ids.pc);
  await page.evaluate(() => setTool("fog")); await page.check("#fogAuto");
  expect(await shown(page, 12, 11)).toBe(true); expect(await shown(page, 20, 11)).toBe(false);
  /* nessun PG vede la porta: aprendola non si rivela nulla */
  await page.evaluate(() => fogAll(false));
  await page.evaluate(id => setDoor("open", id), ids.door);
  expect(await page.evaluate(() => M.fog.shown.some(r => r.includes("1")))).toBe(false);
});
