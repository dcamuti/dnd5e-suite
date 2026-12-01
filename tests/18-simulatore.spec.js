// Simulatore di combattimento (Incontri): regole, IA, risorse, statistiche e finestra "Simula".
const { test, expect, open, makeChar, xss, TRAP } = require("./helpers");

/* creature di prova (formato del profilo di combattimento) */
const unit = (name, o = {}) => Object.assign({ name, ac: 10, hpM: 20, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const dummy = (o = {}) => unit("Bersaglio", Object.assign({ ac: 15, hpM: 1e7 }, o));
/* esegue nella pagina: E = motore */
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("stesso seme = stesso risultato; probabilità di colpire e di fallire il TS come da regole", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const one = s => E.runMany({ party: a.party, enemies: a.enemies, opts: { seed: s, maxRounds: 20 } }, 0, 500);
    const x = one("s1"), y = one("s1"), z = one("s2");
    return { same: JSON.stringify(x) === JSON.stringify(y), diff: JSON.stringify(x) !== JSON.stringify(z), hits: x.units.pc0.dealt / (500 * 20), draws: x.draw,
      save: E.runMany({ party: a.saver, enemies: a.enemies, opts: { seed: "t", maxRounds: 20 } }, 0, 500).units.pc0.dealt / (500 * 20) };
  }, { party: [unit("A", { actions: [atk("x", 5, "", 1, "piercing")] })], enemies: [dummy()],
       saver: [unit("S", { actions: [{ id: "s", name: "s", cost: "action", kind: "save", save: "dex", dc: 15, half: true, dmg: [{ d: "", b: 10, t: "fire" }] }] })],
       enemiesSave: [] });
  expect(r.same).toBe(true);
  expect(r.diff).toBe(true);
  expect(r.draws).toBe(500);                       // il bersaglio non muore: pareggio a 20 round
  expect(Math.abs(r.hits - 0.55)).toBeLessThan(0.02);   // +5 contro CA 15: 11+ su d20
  expect(Math.abs(r.save - 8.5)).toBeLessThan(0.25);    // TS +0 contro CD 15: fallisce il 70% (10 danni), riesce il 30% (5)
});

test("critici, resistenze, immunità, armi non magiche e opzione «armi magiche»", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (enemy, opts = {}) => E.runMany({ party: a.party, enemies: [enemy], opts: Object.assign({ seed: "c", maxRounds: 20 }, opts) }, 0, 300).units.pc0.dealt / 6000;
    return { plain: run(a.t), res: run(a.tRes), imm: run(a.tImm), vul: run(a.tVul), nm: run(a.tNm), nmMagic: run(a.tNm, { pcMagic: true }) };
  }, { party: [unit("A", { actions: [atk("w", 30, "1d6", 0, "slashing", { from: "weapon" })] })],
       t: dummy(), tRes: dummy({ res: ["slashing"] }), tImm: dummy({ imm: ["slashing"] }), tVul: dummy({ vul: ["slashing"] }), tNm: dummy({ res: ["slashing:nm"] }) });
  /* colpisce sempre tranne l'1 naturale; il 20 raddoppia i dadi: 0,90×3,5 + 0,05×7 = 3,5 */
  expect(Math.abs(r.plain - 3.5)).toBeLessThan(0.15);
  expect(r.imm).toBe(0);
  expect(r.res).toBeLessThan(r.plain * 0.55);
  expect(r.vul).toBeGreaterThan(r.plain * 1.8);
  expect(r.nm).toBeLessThan(r.plain * 0.55);
  expect(Math.abs(r.nmMagic - r.plain)).toBeLessThan(0.2);
});

test("multiattacco, ricarica, azioni leggendarie e usi al giorno", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const x = E.runMany({ party: [a.dummyPc], enemies: [a.boss], opts: { seed: "m", maxRounds: 10 } }, 0, 200).units.mon0.uses;
    return x;
  }, { dummyPc: unit("Muro", { ac: 40, hpM: 1e7 }),
       boss: unit("Drago", { pools: { legendary: 3 }, actions: [
         atk("bite", 5, "1d10", 0, "piercing"), atk("claw", 5, "1d6", 0, "slashing"),
         { id: "multi", name: "Multiattacco", cost: "action", kind: "multi", seq: [{ ref: "bite", n: 1 }, { ref: "claw", n: 2 }], dmg: [] },
         { id: "breath", name: "Soffio", cost: "action", kind: "save", save: "dex", dc: 30, half: true, recharge: 6, targets: 3, dmg: [{ d: "20d6", b: 0, t: "fire" }] },
         { id: "slam", name: "Schianto", cost: "action", kind: "save", save: "dex", dc: 30, half: false, uses: { pool: "slam", perDay: 1 }, dmg: [{ d: "15d6", b: 0, t: "bludgeoning" }] },
         { id: "tail", name: "Coda", cost: "legendary", kind: "ref", ref: "claw", legCost: 1, dmg: [] }] }) });
  /* 10 round × 200: soffio al primo round e poi con ricarica 6 (≈1/6 dei round), schianto 1 volta, il resto multiattacco;
     una sola altra creatura → una leggendaria per round */
  expect(r.slam).toBe(200);
  expect(r.breath / 200).toBeGreaterThan(1.8);
  expect(r.breath / 200).toBeLessThan(3.2);
  expect(r.multi + r.breath + r.slam).toBe(2000);
  expect(r.tail).toBe(2000);
});

test("risorse: prudente non spende slot, equilibrato sì quando conviene; cure ai compagni a terra; senza TS contro la morte", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (res, extra = {}) => E.runMany({ party: a.party, enemies: a.enemies, opts: Object.assign({ seed: "r", resources: res, maxRounds: 20 }, extra) }, 0, 300);
    const none = run("none"), bal = run("balanced"), all = run("all"), noDs = run("balanced", { deathSaves: false });
    return { none: none.units.pc1.slots, bal: bal.units.pc1.slots, all: all.units.pc1.slots, heals: bal.units.pc1.uses.hw || 0,
      died: bal.units.pc0.died, diedNoDs: noDs.units.pc0.died, ex: E.example({ party: a.party, enemies: a.enemies, opts: { seed: "r" } }).log };
  }, { party: [unit("Guerriero", { ac: 12, hpM: 30, actions: [atk("w", 6, "1d8", 3, "slashing", { from: "weapon", repeat: 2 })] }),
               unit("Chierico", { ac: 16, hpM: 30, pools: { slots: [4, 3] }, actions: [
                 { id: "sf", name: "Fiamma Sacra", cost: "action", kind: "save", save: "dex", dc: 14, half: false, dmg: [{ d: "1d8", b: 0, t: "radiant" }] },
                 { id: "gb", name: "Dardo Guidato", cost: "action", kind: "attack", toHit: 6, uses: { pool: "slots", lv: 1 }, dmg: [{ d: "4d6", b: 0, t: "radiant" }] },
                 { id: "hw", name: "Parola Guaritrice", cost: "bonus", kind: "heal", uses: { pool: "slots", lv: 1 }, targets: 1, dmg: [{ d: "1d4", b: 3 }] }] })],
       enemies: [unit("Orco", { ac: 11, hpM: 60, saves: { dex: -1 }, actions: [atk("c", 6, "2d8", 4, "bludgeoning")] })] });
  expect(r.none).toEqual({});
  expect((r.bal[1] || 0) + (r.bal[2] || 0)).toBeGreaterThan(0);
  expect((r.all[1] || 0) + (r.all[2] || 0)).toBeGreaterThanOrEqual((r.bal[1] || 0) + (r.bal[2] || 0));
  expect(r.heals).toBeGreaterThan(0);
  expect(r.diedNoDs).toBe(0);   // senza TS contro la morte un PG a 0 PF esce dal combattimento
  expect(r.ex[0]).toMatch(/^Iniziativa: /);
  expect(r.ex.some(l => /Round 1/.test(l))).toBe(true);
});

test("finestra Simula: party dalle Schede PG, mostri dall'incontro, risultati e combattimento d'esempio", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  await makeChar(page, "Aria " + TRAP, 5);
  await makeChar(page, "Bruno", 5);
  await page.goto("/encounters/index.html"); await page.waitForTimeout(300);
  /* senza incontro: avviso, nessuna finestra */
  await page.evaluate(() => { ENC = []; openSim(); });
  await expect(page.locator("#simModal")).toBeHidden();
  await page.evaluate(() => { const i = n => MONSTERS.findIndex(m => m.n === n); ENC = [{ i: i("Goblin"), q: 3 }, { i: i("Bugbear"), q: 1 }]; renderEnc(); });
  await page.locator(".btn", { hasText: "Simula" }).first().click();
  await expect(page.locator("#simModal")).toBeVisible();
  await expect(page.locator(".simPc:checked")).toHaveCount(2);
  await page.selectOption("#simN", "100"); await page.fill("#simSeed", "prova");
  await page.click("#simGo");
  await expect(page.locator(".sim-cards")).toBeVisible({ timeout: 20000 });
  await expect(page.locator(".sim-tab tbody tr")).toHaveCount(6);
  await expect(page.locator(".sim-tab")).toContainText("Goblin 3");
  const first = await page.locator(".sim-cards").innerText();
  /* stesso seme: stesso risultato */
  await page.click("#simGo"); await expect(page.locator(".sim-cards")).toBeVisible({ timeout: 20000 });
  expect(await page.locator(".sim-cards").innerText()).toBe(first);
  expect(await page.locator(".sim-log pre").textContent()).toMatch(/Iniziativa:/);
  expect(await xss(page)).toEqual({ script: 0, markup: 0 });
  /* le opzioni restano per la sessione */
  await page.selectOption("#simRes", "none"); await page.click("#simGo"); await expect(page.locator(".sim-cards")).toBeVisible({ timeout: 20000 });
  await page.evaluate(() => closeSim()); await page.locator(".btn", { hasText: "Simula" }).first().click();
  expect(await page.locator("#simRes").inputValue()).toBe("none");
});
