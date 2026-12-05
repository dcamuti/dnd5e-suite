// Vista giocatori: schermo nero, handout (enigma salvato, immagine, testo libero), invio dagli Enigmi.
const { test, expect, open, TRAP, xss } = require("./helpers");

async function masterAndView(page, context) {
  await open(page, "maps"); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(400);
  await page.evaluate(() => { setTool("pv"); saveNow(); });
  const id = await page.evaluate(() => M.id);
  const pv = await context.newPage(); await pv.goto("/maps/index.html#view=" + id); await pv.waitForTimeout(500);
  return pv;
}

test("schermo nero e testo libero: compaiono nella vista giocatori, l'indicatore li segue, «Torna alla mappa» li toglie", async ({ page, context }) => {
  const pv = await masterAndView(page, context);
  await expect(page.locator("#pvNow")).toHaveText("Ora: la mappa");
  await page.fill("#scrTxt", "Torniamo tra 5 minuti");
  await page.click("#scrBlackBtn");
  await expect(pv.locator("#pvScr .pv-black")).toContainText("Torniamo tra 5 minuti");
  await expect(page.locator("#pvNow")).toHaveText("Ora: schermo nero");
  /* la scritta si aggiorna mentre lo schermo è nero */
  await page.fill("#scrTxt", "Pausa pizza");
  await expect(pv.locator("#pvScr .pv-black")).toContainText("Pausa pizza");
  /* tasto N: alterna lo schermo nero */
  await page.focus("#vp"); await page.keyboard.press("n");
  await expect(pv.locator("#pvScr")).toHaveCount(0);
  await page.keyboard.press("n");
  await expect(pv.locator("#pvScr .pv-black")).toHaveCount(1);
  /* testo libero, con HTML che deve restare testo */
  await page.evaluate(() => scrPick());
  /* la finestra porta il focus sul testo dopo un attimo: se succedesse durante il fill del titolo, il titolo finirebbe nel testo */
  await expect(page.locator("#scrTB")).toBeFocused();
  await page.fill("#scrTT", "Lettera del barone");
  await page.fill("#scrTB", "Venite alla torre a mezzanotte.\n<img src=x onerror=alert(1)>");
  await page.click("#scrPickOv button[data-txt]");
  await expect(pv.locator("#pvScr .pv-txt h3")).toHaveText("Lettera del barone");
  await expect(pv.locator("#pvScr .pv-txt .body")).toContainText("<img src=x onerror=alert(1)>");
  expect(await pv.locator("#pvScr img").count()).toBe(0);
  await expect(page.locator("#pvNow")).toContainText("testo «Lettera del barone»");
  /* una vista giocatori riaperta riprende quello che si sta mostrando */
  await pv.close();
  const pv2 = await context.newPage(); await pv2.goto("/maps/index.html#view=" + await page.evaluate(() => M.id)); await pv2.waitForTimeout(600);
  await expect(pv2.locator("#pvScr .pv-txt")).toHaveCount(1);
  await page.click("#scrMapBtn");
  await expect(pv2.locator("#pvScr")).toHaveCount(0);
  await expect(page.locator("#pvNow")).toHaveText("Ora: la mappa");
});

test("handout: enigma salvato (senza soluzione) e immagine della libreria", async ({ page, context }) => {
  const pv = await masterAndView(page, context);
  await page.evaluate(() => dbSet("puzzles", [{ id: "pz_1", name: "Pergamena cifrata", tipo: "Cifrario", player: '<div class="scroll-out"><h3>Pergamena</h3><div class="body">KHOOR</div></div>', dm: '<div class="dm-box">SOLUZIONE: HELLO</div>' }]));
  await page.evaluate(() => scrPick());
  await page.click('#scrPickOv button[data-pz="pz_1"]');
  const frame = pv.frameLocator("#pvScr iframe");
  await expect(frame.locator("#showBody")).toContainText("KHOOR");
  expect(await frame.locator("body").textContent()).not.toContain("SOLUZIONE");
  await expect(frame.locator("#showMode .closebar")).toBeHidden();
  await expect(page.locator("#pvNow")).toHaveText("Ora: enigma «Pergamena cifrata»");
  /* immagine: una dalla libreria */
  await page.evaluate(async () => { const c = document.createElement("canvas"); c.width = 40; c.height = 30; c.getContext("2d").fillRect(0, 0, 40, 30);
    const blob = await new Promise(r => c.toBlob(r, "image/png")); await assetPut({ id: "img_t1", name: "Ritratto del barone", kind: "token", w: 40, h: 30, size: blob.size, blob });
    await loadLibrary(); pvPost({ t: "assets" }); });
  await page.waitForTimeout(400);
  await page.evaluate(() => scrPick());
  await page.click('#scrPickOv button[data-img="img_t1"]');
  await expect(pv.locator("#pvScr img.pv-img")).toHaveCount(1);
  await expect(page.locator("#pvNow")).toHaveText("Ora: immagine «Ritratto del barone»");
});

test("dagli Enigmi: «Invia alla vista giocatori» arriva sulla TV; senza vista giocatori lo dice", async ({ page, context }) => {
  const pv = await masterAndView(page, context);
  const pz = await context.newPage(); await pz.goto("/puzzles/index.html"); await pz.waitForTimeout(500);
  await pz.evaluate(t => setCur({ tipo: "Indovinello", titolo: "La sfinge", player: '<div class="scroll-out"><h3>La sfinge</h3><div class="body">' + t + '</div></div>', dm: '<div class="dm-box">Risposta: l\'uomo</div>', testo: "x" }),
    "Chi cammina a quattro zampe?");
  await pz.evaluate(() => sendToMaps());
  await expect(pv.frameLocator("#pvScr iframe").locator("#showBody")).toContainText("Chi cammina a quattro zampe?");
  await expect(page.locator("#pvNow")).toHaveText("Ora: enigma «La sfinge»");
  expect(await pz.evaluate(() => (window.__uiLog || []).length)).toBe(0);
  /* vista giocatori chiusa: avviso */
  await pv.close();
  await pz.evaluate(() => sendToMaps()); await pz.waitForTimeout(1500);
  expect(await pz.evaluate(() => (window.__uiLog || []).join())).toContain("Vista giocatori non trovata");
});

test("modalità TV degli Enigmi: il testo che arriva dal link è ripulito", async ({ page }) => {
  await open(page, "puzzles");
  const b64 = await page.evaluate(t => btoa(unescape(encodeURIComponent(JSON.stringify({ t: "pz", tipo: "x", titolo: "y", player: '<div class="scroll-out"><div class="body">' + t + '</div></div>' })))), TRAP);
  await page.goto("about:blank"); await page.goto("/puzzles/index.html#tv=" + b64); await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.body.classList.contains("tvmode"))).toBe(true);
  /* l'handout è HTML: i tag innocui restano, gli script e gli attributi on… no */
  expect((await xss(page)).script).toBe(0);
  expect(await page.evaluate(() => document.querySelectorAll("#showBody [onerror]").length)).toBe(0);
  await expect(page.locator(".app-header")).toBeHidden();
});
