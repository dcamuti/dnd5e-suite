// Combattimento: movimento misurato mentre si trascina un token, aree con durata.
const { test, expect, open } = require("./helpers");

async function setup(page) {
  await open(page, "maps");
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  return page.evaluate(() => {
    if (!M) newMap();
    const fl = CH[M.palette.findIndex(p => p.k === "floor")];
    for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) setCell(x, y, fl);
    buildStage();
    const tok = PALETTE_ITEMS.flatMap(g => g[1]).find(i => i[0] === "token");
    addObject(tok, 1, 2); const a = M.objects.at(-1); a.label = "Ayla"; a.spd = 30;
    VIEW.z = 1; VIEW.x = 20; VIEW.y = 20; applyView(); renderObjs(); saveNow();
    return { a: a.id, rubble: M.palette.findIndex(p => p.pattern === "rubble") };
  });
}
/* trascina il token in (x,y) e, se «hold», resta col tasto premuto */
async function drag(page, id, x, y, hold) {
  const b = await page.locator(`#objs .obj[data-id="${id}"]`).boundingBox(), st = await page.locator("#stage").boundingBox(), z = await page.evaluate(() => VIEW.z);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
  await page.mouse.move(st.x + (x + .5) * 32 * z, st.y + (y + .5) * 32 * z, { steps: 8 });
  if (!hold) await page.mouse.up();
}

test("movimento: percorso e piedi durante il trascinamento, colori per velocità e Scatto, poi sparisce", async ({ page }) => {
  const ids = await setup(page);
  await drag(page, ids.a, 5, 2, true);
  await expect(page.locator("#mvPath")).toContainText("20 / 30 ft");
  expect(await page.locator("#mvPath line").nth(1).getAttribute("stroke")).toBe("#7dbb3c");
  const st = await page.locator("#stage").boundingBox();
  await page.mouse.move(st.x + 9.5 * 32, st.y + 2.5 * 32, { steps: 4 });
  await expect(page.locator("#mvPath")).toContainText("40 / 30 ft · Scatto");
  expect(await page.locator("#mvPath line").nth(1).getAttribute("stroke")).toBe("#e8a33a");
  await page.mouse.move(st.x + 14.5 * 32, st.y + 2.5 * 32, { steps: 4 });
  await expect(page.locator("#mvPath")).toContainText("troppo");
  await page.mouse.up();
  expect(await page.locator("#mvPath").innerHTML()).toBe("");
});

test("movimento: il terreno difficile conta il doppio; la velocità arriva dal bestiario", async ({ page }) => {
  const ids = await setup(page);
  expect(await page.evaluate(() => { const fl = CH[M.palette.findIndex(p => p.k === "floor")]; return moveCost({ x: 1, y: 2 }, { x: 5, y: 2 }, 1) })).toBe(20);
  const cost = await page.evaluate(r => {
    let i = r; if (i < 0) { M.palette.push({ k: "rubble", n: "Detriti (terreno difficile)", pattern: "rubble", color: "#5a5047" }); i = M.palette.length - 1 }
    setCell(3, 2, CH[i]); setCell(4, 2, CH[i]); return moveCost({ x: 1, y: 2 }, { x: 5, y: 2 }, 1) }, ids.rubble);
  expect(cost).toBe(30);
  expect(await page.evaluate(() => [tokSpeed({ type: "token", ref: { t: "mon", n: "Goblin" } }), tokSpeed({ type: "token", ref: { t: "mon", n: "Bat" } }), tokSpeed({ type: "token", label: "x" }), ftOfSpd("9 m, volo 18 m"), ftOfSpd(30)]))
    .toEqual([30, 5, null, 30, 30]);
  /* nel pannello la velocità si scrive e si toglie */
  await page.evaluate(id => { SEL = id; renderSel() }, ids.a);
  await page.fill("#sSpd", ""); await page.locator("#sSpd").dispatchEvent("change");
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).spd, ids.a)).toBeUndefined();
  await page.fill("#sSpd", "35"); await page.locator("#sSpd").dispatchEvent("change");
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).spd, ids.a)).toBe(35);
});

test("movimento in combattimento: i piedi si sommano nel turno e ripartono al turno dopo; i giocatori vedono il percorso", async ({ page, context }) => {
  const ids = await setup(page);
  await page.evaluate(() => { dbSet("encTrk", { list: [{ id: "u1", name: "Ayla", pc: true, hp: 10, hpMax: 10 }, { id: "u2", name: "Orco", hp: 15, hpMax: 15 }], turn: 0, round: 1, fx: [] }); TRKC = null });
  const pv = await context.newPage(); await pv.setViewportSize({ width: 900, height: 600 });
  await pv.goto("/maps/index.html#view=" + await page.evaluate(() => M.id)); await pv.waitForTimeout(700);
  await drag(page, ids.a, 3, 2);
  await drag(page, ids.a, 6, 2, true);
  await expect(page.locator("#mvPath")).toContainText("25 / 30 ft");
  await expect(pv.locator("#mvPath")).toContainText("25 / 30 ft");
  await page.mouse.up();
  await expect(pv.locator("#mvPath line")).toHaveCount(0);
  await page.evaluate(() => trkNext());
  await drag(page, ids.a, 7, 2, true);
  await expect(page.locator("#mvPath")).toContainText("5 / 30 ft");
  await page.mouse.up();
});

test("aree: durata in round crea l'effetto nel tracker e l'area sparisce alla fine; l'istantanea al turno dopo", async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { dbSet("encTrk", { list: [{ id: "u1", name: "Ayla", pc: true, hp: 10, hpMax: 10 }, { id: "u2", name: "Orco", hp: 15, hpMax: 15 }], turn: 0, round: 1, fx: [] }); TRKC = null;
    M.areas.push({ id: "ar1", shape: "circle", x: 4, y: 4, n: 2, color: "#e2572b", label: "Nube" }, { id: "ar2", shape: "circle", x: 8, y: 4, n: 4, color: "#e2572b", label: "Palla di fuoco" });
    SEL = "ar1"; renderObjs(); renderSel(); });
  await page.selectOption("#arDur", "1");
  const fx = await page.evaluate(() => trkRead().fx);
  expect(fx).toHaveLength(1); expect(fx[0]).toMatchObject({ name: "Nube", rds: 1 });
  expect(await page.evaluate(() => M.areas.find(a => a.id === "ar1").fx)).toBe(fx[0].id);
  await page.evaluate(() => { SEL = "ar2"; renderSel() });
  await page.selectOption("#arDur", "inst");
  expect(await page.evaluate(() => M.areas.find(a => a.id === "ar2").inst)).toBe("1:0");
  /* cambiare durata toglie l'effetto creato prima */
  await page.selectOption("#arDur", "10"); await page.selectOption("#arDur", "inst");
  expect(await page.evaluate(() => trkRead().fx.length)).toBe(1);
  /* turno dopo: via l'istantanea, la «Nube» c'è ancora (stesso round) */
  await page.evaluate(() => trkNext());
  expect(await page.evaluate(() => M.areas.map(a => a.id))).toEqual(["ar1"]);
  /* nuovo round: l'effetto di 1 round finisce, l'area con lui */
  await page.evaluate(() => trkNext());
  expect(await page.evaluate(() => M.areas.length)).toBe(0);
  /* salvate e ricaricate, le durate restano */
  expect(await page.evaluate(() => normalizeMap({ id: "m", name: "x", grid: M.grid, palette: M.palette, terrain: M.terrain, objects: [], areas: [{ id: "a", shape: "circle", x: 1, y: 1, n: 2, inst: "3:1" }] }).areas[0].inst)).toBe("3:1");
});
