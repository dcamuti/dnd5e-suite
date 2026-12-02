// Contenuti generati modificabili dal master: NPC, Mondo, Incontri salvati, Enigmi.
const { test, expect, open } = require("./helpers");

test("NPC: «Modifica» riscrive i campi, il 🎲 su una sezione ritoccata chiede conferma, «Rigenera tutto» la conserva, il salvataggio aggiorna il Diario", async ({ page }) => {
  await open(page, "npcs");
  await page.evaluate(() => { genNpc(); saveNpc(); });
  /* già nel Diario con una nota scritta lì */
  await page.evaluate(() => { const D = diaryLoad(); D.npcs = D.npcs || []; D.npcs.push({ id: "d1", name: N.name, src: { t: "npc", id: N.id }, note: "Nota del diario" }); diarySave(D) });
  await page.click("#npcEditBtn");
  await expect(page.locator("#npcEditBtn")).toContainText("Fatto");
  const name = page.locator("#dossier .nname input");
  await name.fill("Bertoldo il Tessitore");
  await page.locator('#dossier textarea[aria-label]').first().fill("Un segreto riscritto a mano");
  await page.click("#npcEditBtn");
  await expect(page.locator("#dossier")).toContainText("Bertoldo il Tessitore");
  expect(await page.evaluate(() => N.ed && N.ed.nome)).toBe(true);
  /* rigenerare il nome ritoccato chiede conferma: «Annulla» lo lascia */
  await page.evaluate(() => { window.__uiQueue = ["no"] });
  await page.evaluate(() => reroll("nome"));
  expect(await page.evaluate(() => N.name)).toBe("Bertoldo il Tessitore");
  /* «Rigenera tutto» conserva le sezioni ritoccate e l'id */
  const id = await page.evaluate(() => N.id);
  await page.evaluate(() => rerollAll());
  expect(await page.evaluate(() => [N.name, N.id])).toEqual(["Bertoldo il Tessitore", id]);
  await page.evaluate(() => saveNpc());
  const d = await page.evaluate(() => diaryLoad().npcs.find(x => x.src && x.src.id === N.id));
  expect(d.name).toBe("Bertoldo il Tessitore");
  expect(d.note).toContain("Nota del diario");
  expect(await page.evaluate(() => roster().filter(x => x.id === N.id).length)).toBe(1);
});

test("NPC: i campi in modifica non eseguono codice", async ({ page }) => {
  await open(page, "npcs");
  await page.evaluate(() => genNpc());
  await page.click("#npcEditBtn");
  await page.locator("#dossier .nname input").fill('<img src=x onerror="window.__pwn=1">');
  await page.click("#npcEditBtn");
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__pwn)).toBeUndefined();
  await expect(page.locator("#dossier img[src=x]")).toHaveCount(0);
});

test("Mondo: modifica di una locanda, salvataggio che aggiorna (non duplica) e note del master", async ({ page }) => {
  await open(page, "world");
  await page.evaluate(() => { showTab("inn"); run("inn") });
  await page.waitForTimeout(300);
  await page.evaluate(() => saveCur("inn"));
  const n0 = await page.evaluate(() => (world().saved || []).length);
  await page.locator("#view-inn .btn", { hasText: "Modifica" }).click();
  await page.locator("#out-inn input[data-n]").fill("Il Grifone Zoppo");
  await page.locator("#out-inn textarea[data-note]").fill("Il locandiere è una spia");
  await page.locator("#view-inn .btn", { hasText: "Fatto" }).click();
  await expect(page.locator("#out-inn")).toContainText("Il Grifone Zoppo");
  await expect(page.locator("#out-inn")).toContainText("Il locandiere è una spia");
  await page.evaluate(() => saveCur("inn"));
  const s = await page.evaluate(() => world().saved);
  expect(s.length).toBe(n0);
  expect(s[0].title).toContain("Il Grifone Zoppo");
  /* rigenerare dopo una modifica chiede conferma */
  await page.evaluate(() => { window.__uiQueue = ["no"] });
  await page.evaluate(() => run("inn"));
  await expect(page.locator("#out-inn")).toContainText("Il Grifone Zoppo");
});

test("Incontri: un incontro riaperto dall'Archivio si rinomina, prende note e si aggiorna", async ({ page }) => {
  await open(page, "encounters");
  await page.evaluate(() => { window.__uiQueue = [{ btn: "yes", fields: { v: "Imboscata <b>al guado</b>" } }] });
  await page.evaluate(async () => { genEnc(true); await saveEnc() });
  const l0 = await page.evaluate(() => encSaved());
  const e0 = l0[l0.length - 1];
  expect(e0.name).toBe("Imboscata <b>al guado</b>");
  /* nell'Archivio il nome è testo, non markup */
  await page.evaluate(() => openEncSaved());
  await expect(page.locator("#encSavedList .en b")).toHaveCount(0);
  await page.evaluate(id => loadEnc(id), e0.id);
  await page.evaluate(() => encEdit(true));
  await page.locator("#encName").fill("Imboscata al ponte");
  await page.locator("#encNote").fill("I goblin fuggono a metà PF");
  await page.evaluate(async () => { encEdit(false); await saveEnc() });
  const l1 = await page.evaluate(() => encSaved());
  expect(l1.length).toBe(l0.length);
  const e1 = l1.find(x => x.id === e0.id);
  expect(e1.name).toBe("Imboscata al ponte");
  expect(e1.note).toBe("I goblin fuggono a metà PF");
  await expect(page.locator(".enc-note")).toContainText("goblin");
  /* un incontro nuovo non è più quello aperto */
  await page.evaluate(() => genEnc(true));
  expect(await page.evaluate(() => ENC_META)).toBeNull();
});

test("Enigmi: modifica a mano del testo, ripulita da script, salvataggio e aggiornamento", async ({ page }) => {
  await open(page, "puzzles");
  await page.evaluate(() => { showTab("log"); genLogic() });
  await page.waitForTimeout(200);
  await page.locator("#view-log .pz-edit-btn").first().click();
  await expect(page.locator(".pz-editing")).toHaveCount(1);
  await page.evaluate(() => { const h = CUR_EL.querySelector("h3"); h.textContent = "Il trono dei tre re"; CUR_EL.firstElementChild.insertAdjacentHTML("beforeend", '<img src=x onerror="window.__pwn=1"><script>window.__pwn=2</script><a href="javascript:alert(1)">x</a>') });
  /* l'immagine inserita qui sopra scatta subito nella pagina: conta solo che dopo «Fatto» non torni a scattare */
  await page.waitForTimeout(150); await page.evaluate(() => { delete window.__pwn });
  await page.locator("#view-log .pz-edit-btn").first().click();
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__pwn)).toBeUndefined();
  const c = await page.evaluate(() => ({ t: CUR.titolo, p: CUR.player }));
  expect(c.t).toBe("Il trono dei tre re");
  expect(c.p).not.toMatch(/onerror|<script|javascript:/i);
  await page.evaluate(() => { window.__uiQueue = ["yes"] });
  await page.evaluate(async () => await savePz());
  const l = await page.evaluate(() => pzAll());
  expect(l[0].name).toBe("Il trono dei tre re");
  /* salvato una volta, il successivo «Salva» aggiorna */
  await page.evaluate(async () => { CUR.player += "<p>aggiunta</p>"; await savePz() });
  const l2 = await page.evaluate(() => pzAll());
  expect(l2.length).toBe(l.length);
  expect(l2[0].player).toContain("aggiunta");
});
