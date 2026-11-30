// Forma Selvatica (Circolo della Luna) e manovre del Maestro di Battaglia: profilo e simulatore.
const { test, expect, open, makeChar } = require("./helpers");

const withPc = (page, pc, fn) => page.evaluate(([pc, fn]) => {
  const saved = C; C = Object.assign({ race: "Human", sub: null, level: 1, method: "pb", base: { str: 15, dex: 14, con: 14, int: 10, wis: 15, cha: 10 },
    flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "Chain Mail", shield: false, weapons: ["Longsword"], inv: "" }, hpMode: "avg" }, pc);
  try { return new Function("return (" + fn + ")()")(); } finally { C = saved; }
}, [pc, fn.toString()]);
const prof = (page, pc) => withPc(page, pc, () => combatProfile(C));

test("profilo: Forma Selvatica per livello e circolo; dadi e manovre del Maestro di Battaglia", async ({ page }) => {
  await open(page, "characters");
  const moon = await prof(page, { cls: "Druid", subclass: "Circle of the Moon", level: 9 });
  expect(moon.wildShape).toEqual({ moon: true, cr: 3, fly: true, swim: true, magic: true });
  expect(moon.pools.ws).toBe(2);
  expect(moon.missing.some(m => /Luna/.test(m))).toBe(false);
  const land = await prof(page, { cls: "Druid", subclass: "Circle of the Land", level: 4 });
  expect(land.wildShape).toMatchObject({ moon: false, cr: 0.5, fly: false, swim: true });
  expect(land.missing).toContain("Forma Selvatica (simulata solo per il Circolo della Luna)");

  const bm = await prof(page, { cls: "Fighter", subclass: "Battle Master", level: 10,
    copts: { "manv@Fighter": ["Trip Attack", "Precision Attack", "Parry", "Riposte", "Rally"] } });
  expect(bm.pools.sup).toBe(5);
  expect(bm.maneuvers).toEqual({ die: "1d10", dmg: true, precision: true, dc: 15, trip: true, menacing: false });
  expect(bm.missing).toContain("Incitare (manovra)");
  expect(bm.react).toMatchObject({ parryMan: 2, riposte: 1 });   // Parata (dado + Des 15 → +2) e Risposta: reazioni simulate
  expect(bm.missing.some(m => /Maestro di Battaglia/.test(m))).toBe(false);
  /* Tecnica Superiore (stile): 1 dado d6 */
  const st = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Superior Technique"], "manvst@Fighter": ["Precision Attack"] } });
  expect(st.pools.sup).toBe(1);
  expect(st.maneuvers).toMatchObject({ die: "1d6", dmg: false, precision: true, trip: false });
});

const unit = (name, o = {}) => Object.assign({ name, ac: 10, hpM: 30, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: Forma Selvatica (PF della bestia, ritorno con danno in eccesso) e manovre", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "w", maxRounds: 20 }, opts) }, 0, 300);
    const ws = run([a.druid], [a.brute]);
    const ex = E.example({ party: [a.druid], enemies: [a.brute], opts: { seed: "w" } }).log;
    const all = run([a.bm], [a.dummy], { resources: "all" }), bal = run([a.bm], [a.dummy]), none = run([a.bm], [a.dummy], { resources: "none" });
    const prec = run([a.prec], [a.dummyHigh], { resources: "all" }), noPrec = run([a.prec], [a.dummyHigh], { resources: "none" });
    return { wsUses: ws.units.pc0.res.ws, taken: ws.units.pc0.taken, ex,
      supAll: all.units.pc0.res.sup, supBal: bal.units.pc0.res.sup, supNone: none.units.pc0.res.sup || 0,
      dAll: all.units.pc0.dealt, dNone: none.units.pc0.dealt, prec: prec.units.pc0.dealt, noPrec: noPrec.units.pc0.dealt };
  }, {
    druid: unit("Druida", { hpM: 20, pools: { ws: 2 }, wildShape: { moon: true, cr: 1, magic: false },
      wsForm: unit("Orso Bruno", { ac: 11, hpM: 34, saves: { str: 4, dex: 0, con: 3, int: -4, wis: 1, cha: -2 }, actions: [atk("bite", 6, "1d8", 4, "piercing", { from: "monster" })] }),
      actions: [atk("staff", 4, "1d6", 2, "bludgeoning")] }),
    brute: unit("Bruto", { hpM: 1e6, actions: [atk("c", 30, "", 10, "bludgeoning", { from: "monster" })] }),
    bm: unit("Maestro", { pools: { sup: 4 }, maneuvers: { die: "1d8", dmg: true, precision: false }, actions: [atk("w", 30, "", 5, "slashing", { repeat: 2 })] }),
    prec: unit("Preciso", { pools: { sup: 4 }, maneuvers: { die: "1d8", dmg: false, precision: true }, actions: [atk("w", 0, "", 5, "slashing")] }),
    dummy: unit("Bersaglio", { hpM: 1e7 }),
    dummyHigh: unit("Bersaglio", { ac: 15, hpM: 1e7 }),
  });
  /* due trasformazioni (34 PF ciascuna) prima che il druido (20 PF) vada a terra: 10 danni a round */
  expect(r.wsUses / 300).toBe(2);
  expect(r.ex.some(l => /assume la Forma Selvatica: Orso Bruno/.test(l))).toBe(true);
  expect(r.ex.some(l => /torna alla forma normale/.test(l))).toBe(true);
  expect(r.supAll / 300).toBe(4);
  expect(r.supBal / 300).toBe(4);   // una per turno: in 20 round li usa comunque tutti
  expect(r.supNone).toBe(0);
  expect(r.dAll - r.dNone).toBeGreaterThan(300 * 4 * 4);   // 4 dadi d8 (media 4,5) a combattimento
  expect(r.prec).toBeGreaterThan(r.noPrec);
});

test("finestra Simula: il druido della Luna mostra la bestia scelta dal bestiario", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(() => { C = Object.assign(newChar(), { race: "Human", cls: "Druid", subclass: "Circle of the Moon", level: 6, name: "Luna",
    base: { str: 10, dex: 14, con: 14, int: 10, wis: 16, cha: 10 }, method: "pb" }); saveChar(); });
  await page.goto("/encounters/index.html"); await page.waitForTimeout(300);
  const beast = await page.evaluate(() => { const b = simBeast({ moon: true, cr: 2, fly: false, swim: false }); return b && { name: b.name, hp: b.hpM }; });
  expect(beast).not.toBeNull();
  const tooHigh = await page.evaluate(() => MONSTERS.some(m => m.it === simBeast({ moon: true, cr: 2, fly: false, swim: false }).name && crNum(m.cr) > 2));
  expect(tooHigh).toBe(false);
  await page.evaluate(() => { const i = n => MONSTERS.findIndex(m => m.n === n); ENC = [{ i: i("Goblin"), q: 2 }]; renderEnc(); openSim(); });
  await expect(page.locator("#simBody")).toContainText("Forma Selvatica:");
});
