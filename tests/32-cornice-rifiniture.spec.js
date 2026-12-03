// Rifiniture della cornice: icone degli strumenti delle Mappe, misure uniformi, schede vuote del Mondo.
const { test, expect, open, TRAP, xss } = require("./helpers");

test("mappe: strumenti con icona e nome nella barra, caselle tutte uguali; nessuna emoji nei pulsanti della nebbia", async ({ page }) => {
  await open(page, "maps");
  const tools = page.locator("#rail .rt");
  const read = () => tools.evaluateAll(bs => bs.map(b => ({ svg: !!b.querySelector("svg.ico"), txt: b.lastChild.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) })));
  await expect(tools).toHaveCount(7);
  let info = await read();
  expect(info.every(i => i.svg)).toBe(true);
  expect(info.map(i => i.txt)).toEqual(["Seleziona", "Terreno", "Gomma", "Elementi", "Righello", "Area", "Mappa"]);
  expect(new Set(info.map(i => i.h)).size).toBe(1);
  await page.click('.app-header .modes [data-w="table"]');
  info = await read();
  expect(info.map(i => i.txt)).toEqual(["Seleziona", "Nebbia", "Indica", "Righello", "Area", "Scontro", "Giocatori"]);
  expect(new Set(info.map(i => i.h)).size).toBe(1);
  /* nebbia: ogni pulsante con la sua icona, nessuna emoji rimasta */
  const fog = await page.locator('#panel .pane[data-pane="fog"] button:not([data-sz])').evaluateAll(bs => bs.map(b => ({ svg: !!b.querySelector("svg.ico"), txt: b.textContent.trim() })));
  expect(fog.length).toBe(7);
  expect(fog.every(b => b.svg)).toBe(true);
  expect(fog.map(b => b.txt).filter(t => /\p{Extended_Pictographic}|▭/u.test(t))).toEqual([]);
});

test("misure: pulsanti e campi dei pannelli a 40 px, piccoli a 32", async ({ page }) => {
  for (const t of ["npcs", "encounters", "world", "puzzles", "maps"]) {
    await open(page, t);
    if (t === "maps") await page.evaluate(() => setTool("mapset"));   // pannello con campi e pulsanti
    const h = await page.evaluate(() => {
      const vis = e => e.offsetParent && !e.closest(".app-header,.gbar"), H = e => Math.round(e.getBoundingClientRect().height);
      const pick = sel => [...new Set([...document.querySelectorAll(sel)].filter(vis).map(H))];
      return { btn: pick(".panel .btn:not(.small):not(.sm):not(.tool):not(.fogtool), .side .btn:not(.small):not(.sm):not(.tool):not(.fogtool), .opts .btn:not(.small):not(.sm)"),
        small: pick(".btn.small,.btn.sm"), field: pick(".panel select,.panel input[type=text],.side select,.side input[type=text],.side input[type=number],.opts select,.opts input[type=text],.opts input[type=number]") };
    });
    for (const v of h.btn) expect(v, t + " pulsanti").toBe(40);
    for (const v of h.small) expect(v, t + " piccoli").toBe(32);
    for (const v of h.field) expect(v, t + " campi").toBe(40);
  }
});

test("mondo: scheda vuota con due righe di aiuto, poi gli ultimi tre salvati di quel tipo", async ({ page }) => {
  await open(page, "world");
  await expect(page.locator("#out-set .w-empty")).toContainText("Scegli le opzioni e genera");
  await page.evaluate(trap => { for (let i = 0; i < 4; i++) { $("sSeed").value = "s" + i; run("set"); CUR.set.name = i === 3 ? trap : CUR.set.name; saveCur("set") }
    run("inn"); saveCur("inn") }, TRAP);
  await page.reload(); await page.waitForTimeout(300);
  const rows = page.locator("#out-set .w-rec");
  await expect(rows).toHaveCount(3);
  await expect(page.locator("#out-set .w-empty .btn")).toHaveText(/\(4\)/);
  expect(await xss(page)).toEqual({ script: 0, markup: 0 });
  /* il primo è l'ultimo salvato: si riapre al clic */
  const title = await rows.first().locator("b").textContent();
  await rows.first().click();
  await expect(page.locator("#out-set .w-empty")).toHaveCount(0);
  await expect(page.locator("#out-set")).toContainText(title.slice(0, 10));
  /* le altre schede mostrano solo i propri */
  await page.evaluate(() => showTab("inn"));
  await expect(page.locator("#out-inn .w-rec")).toHaveCount(1);
  await expect(page.locator("#out-rov .w-rec")).toHaveCount(0);
});

test("vista giocatori sul telefono: nomi solo dove c'è spazio, il tocco su un token mostra il suo", async ({ page, context }) => {
  await open(page, "maps");
  await page.evaluate(() => { if (!M) newMap(); const all = PALETTE_ITEMS.flatMap(g => g[1]), tok = all.find(i => JSON.stringify(i).includes("token")) || all[0];
    [[4, 3], [3, 4], [4, 4], [5, 4]].forEach(([x, y], i) => { addObject(tok, x, y); const o = M.objects[M.objects.length - 1]; o.type = "token"; o.label = "Melma Grigia " + (i + 1) }); saveNow(); });
  const id = await page.evaluate(() => M.id);
  const pv = await context.newPage(); await pv.setViewportSize({ width: 412, height: 915 });
  await pv.goto("/maps/index.html#view=" + id + "&lan=1"); await pv.waitForTimeout(600);
  const state = () => pv.evaluate(() => { VIEW.z = 1.25; applyView(); return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => {
    const ls = [...document.querySelectorAll("#objs .obj>.lbl")], on = ls.filter(l => !l.classList.contains("lbl-off"));
    const rs = on.map(l => l.getBoundingClientRect()), hit = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
    r({ total: ls.length, shown: on.map(l => l.textContent), overlap: rs.some((a, i) => rs.some((b, j) => i !== j && hit(a, b))) }) }))) });
  const s1 = await state();
  expect(s1.total).toBe(4); expect(s1.shown.length).toBeGreaterThan(0); expect(s1.shown.length).toBeLessThan(4); expect(s1.overlap).toBe(false);
  const hidden = ["Melma Grigia 1", "Melma Grigia 2", "Melma Grigia 3", "Melma Grigia 4"].find(n => !s1.shown.includes(n));
  /* tocco sul token col nome nascosto */
  const box = await pv.locator("#objs .obj", { hasText: hidden }).locator(".ic").boundingBox();
  await pv.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(pv.locator("#objs .obj.pin")).toHaveCount(1);
  const s2 = await state();
  expect(s2.shown).toContain(hidden); expect(s2.overlap).toBe(false);
});
