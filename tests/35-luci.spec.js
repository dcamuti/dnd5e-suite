// Luci e visione: illuminazione della mappa, sorgenti, muri e porte, scurovisione, cosa vedono i giocatori.
const { test, expect, open } = require("./helpers");

/* due stanze (x 1–12 e 14–25, y 1–11), muro in x=13 con una porta chiusa in (13,6) */
async function setup(page) {
  await open(page, "maps");
  await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  return page.evaluate(() => {
    if (!M) newMap();
    const fl = CH[M.palette.findIndex(p => p.k === "floor")], wl = CH[M.palette.findIndex(p => p.k === "wall")];
    for (let y = 0; y <= 12; y++) for (let x = 0; x <= 26; x++) setCell(x, y, (x === 0 || x === 13 || x === 26 || y === 0 || y === 12) ? wl : fl);
    buildStage();
    const all = PALETTE_ITEMS.flatMap(g => g[1]), tok = all.find(i => i[0] === "token");
    addObject(all.find(i => i[0] === "door" && i[1] === "wooden-door"), 13, 6); const door = M.objects.at(-1);
    addObject(all.find(i => i[1] === "torch"), 6, 6); const torch = M.objects.at(-1);
    addObject(tok, 20, 3); const orc = M.objects.at(-1); orc.label = "Orco";
    renderObjs(); saveNow();
    setTool("mapset");
    return { door: door.id, torch: torch.id, orc: orc.id };
  });
}
const at = (page, x, y) => page.evaluate(([x, y]) => { LIGHTC = null; return lightAt(x, y) }, [x, y]);

test("illuminazione: con luce intensa nulla cambia; al buio la torcia fa luce e penombra, fermata da muri e porte chiuse", async ({ page }) => {
  const ids = await setup(page);
  expect(await at(page, 20, 3)).toBe(2);                              // luce intensa: tutto visibile
  await page.selectOption("#mLight", "dark");
  expect(await page.evaluate(() => M.light)).toBe("dark");
  expect(await at(page, 7, 6)).toBe(2);   // accanto alla torcia (20 ft di luce)
  expect(await at(page, 12, 6)).toBe(1);  // 6 caselle: penombra
  expect(await at(page, 6, 11)).toBe(1);
  expect(await at(page, 15, 6)).toBe(0);  // oltre la porta chiusa
  expect(await at(page, 13, 5)).toBe(1);  // la faccia del muro si vede
  expect(await at(page, 14, 5)).toBe(0);  // oltre il muro no
  await page.evaluate(id => setDoor("open", id), ids.door);
  expect(await at(page, 14, 6)).toBe(1);  // dalla porta aperta passa
  await page.selectOption("#mLight", "dim");
  expect(await at(page, 20, 10)).toBe(1);
});

test("sorgenti dal pannello: lanterna su un token, torcia spenta, misure personalizzate", async ({ page }) => {
  const ids = await setup(page);
  await page.selectOption("#mLight", "dark");
  await page.evaluate(id => { SEL = id; renderSel() }, ids.orc);
  await page.selectOption("#sLight", "lantern");
  expect(await page.evaluate(id => M.objects.find(o => o.id === id).light, ids.orc)).toEqual({ b: 30, d: 30 });
  expect(await at(page, 24, 3)).toBe(2);
  await page.fill("#sLb", "5"); await page.locator("#sLb").dispatchEvent("change");
  expect(await at(page, 24, 3)).toBe(1);
  await expect(page.locator("#sLight")).toHaveValue("custom");
  await page.evaluate(id => { SEL = id; renderSel() }, ids.torch);
  await expect(page.locator("#sLight")).toHaveValue("def");
  await page.selectOption("#sLight", "none");
  expect(await at(page, 7, 6)).toBe(0);
  /* lo stato resta dopo il salvataggio */
  const n = await page.evaluate(() => { const m = normalizeMap(JSON.parse(JSON.stringify(M))); return [m.light, m.objects.find(o => o.icon === "torch").light] });
  expect(n).toEqual(["dark", { b: 0, d: 0 }]);
});

test("scurovisione e giocatori: il buio diventa grigio, la penombra luce; al buio i mostri spariscono, i PG no", async ({ page, context }) => {
  const ids = await setup(page);
  await page.evaluate(() => { const tok = PALETTE_ITEMS.flatMap(g => g[1]).find(i => i[0] === "token"); addObject(tok, 3, 3); const p = M.objects.at(-1); p.label = "Thoradin"; p.dv = 60;
    addObject(tok, 10, 10); M.objects.at(-1).label = "Ratto"; M.objects.find(o => o.icon === "torch").light = { b: 5, d: 5 }; setMapLight("dark"); saveNow(); });
  expect(await at(page, 3, 9)).toBe(3);   // buio entro 60 ft: grigio
  expect(await at(page, 8, 6)).toBe(2);   // penombra della torcia entro la scurovisione: luce
  expect(await page.evaluate(() => { const p = M.objects.find(o => o.label === "Thoradin"); p.dv = 0; LIGHTC = null; const v = lightAt(8, 6); p.dv = 60; LIGHTC = null; return v })).toBe(1);
  const pv = await context.newPage(); await pv.setViewportSize({ width: 1000, height: 600 });
  await pv.goto("/maps/index.html#view=" + await page.evaluate(() => M.id)); await pv.waitForTimeout(800);
  const names = () => pv.evaluate(() => [...document.querySelectorAll("#objs .obj")].map(e => e.textContent.trim()));
  expect(await names()).toEqual(expect.arrayContaining(["Thoradin", "Ratto", "Torcia"]));
  expect(await names()).not.toContain("Orco");
  /* e ai telefoni non parte nemmeno: il tavolo filtra prima dell'invio */
  const tel = () => page.evaluate(() => tavMapFor(JSON.parse(JSON.stringify(M)), { pc: {}, npc: {}, hb: {}, dv: {} }).objects.map(o => o.alias || o.label));
  expect(await tel()).not.toContain("Orco");
  expect(await tel()).toEqual(expect.arrayContaining(["Thoradin", "Ratto"]));
  /* l'orco accende una torcia: ora si vede */
  await page.evaluate(id => { M.objects.find(o => o.id === id).light = { b: 20, d: 20 }; renderObjs(); saveNow() }, ids.orc);
  await expect.poll(names).toContain("Orco");
  /* i dati per i telefoni portano illuminazione, luci e scurovisione dei PG */
  const t = await page.evaluate(() => { const m = JSON.parse(JSON.stringify(M)); m.objects.push({ id: "pcx", type: "token", x: 2, y: 2, size: 1, icon: "person", label: "", ref: { t: "pc", id: "c1" } });
    const r = tavMapFor(m, { pc: { c1: "Ayla" }, npc: {}, hb: {}, dv: { c1: 60 } }); return [r.light, r.objects.find(o => o.id === "pcx").dv, r.objects.find(o => o.label === "Orco" || o.alias === "Orco").light] });
  expect(t).toEqual(["dark", 60, { b: 20, d: 20 }]);
});
