// Rifiniture della cornice: icone degli strumenti delle Mappe, misure uniformi, schede vuote del Mondo.
const { test, expect, open, TRAP, xss } = require("./helpers");

test("mappe: strumenti con icona e nome, caselle tutte uguali; nella fila compatta solo icone", async ({ page }) => {
  await open(page, "maps");
  const tools = page.locator("#toolBtns .btn.tool");
  await expect(tools).toHaveCount(7);
  const info = await tools.evaluateAll(bs => bs.map(b => ({ svg: !!b.querySelector("svg.ico"), txt: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) })));
  expect(info.every(i => i.svg)).toBe(true);
  expect(info.map(i => i.txt)).toEqual(["Seleziona", "Pennello", "Rettangolo", "Riempi", "Gomma", "Righello", "Area"]);
  expect(new Set(info.map(i => i.h)).size).toBe(1);
  /* nessuna emoji rimasta nei pulsanti della nebbia */
  const fog = await page.locator(".fogtools .btn").evaluateAll(bs => bs.map(b => b.textContent.trim()));
  expect(fog.filter(t => /\p{Extended_Pictographic}|▭/u.test(t))).toEqual([]);
  expect(await page.locator("#fTools .btn svg.ico").count()).toBe(9);
});

test("misure: pulsanti e campi dei pannelli a 40 px, piccoli a 32", async ({ page }) => {
  for (const t of ["npcs", "encounters", "world", "puzzles", "maps"]) {
    await open(page, t);
    const h = await page.evaluate(() => {
      const vis = e => e.offsetParent && !e.closest(".app-header,.gbar"), H = e => Math.round(e.getBoundingClientRect().height);
      const pick = sel => [...new Set([...document.querySelectorAll(sel)].filter(vis).map(H))];
      return { btn: pick(".panel .btn:not(.small):not(.sm):not(.tool):not(.fogtool), .side .btn:not(.small):not(.sm):not(.tool):not(.fogtool)"),
        small: pick(".btn.small,.btn.sm"), field: pick(".panel select,.panel input[type=text],.side select,.side input[type=text],.side input[type=number]") };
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
