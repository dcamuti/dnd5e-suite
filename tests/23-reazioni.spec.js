// Reazioni: profilo dei PG e dei mostri, effetti nel simulatore.
const { test, expect, open } = require("./helpers");

const prof = (page, pc) => page.evaluate(pc => { const saved = C;
  C = Object.assign({ race: "Human", sub: null, level: 5, method: "pb", base: { str: 15, dex: 15, con: 14, int: 15, wis: 12, cha: 15 },
    flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "Leather", shield: false, weapons: ["Longsword"], inv: "" }, hpMode: "avg" }, pc);
  try { return combatProfile(C); } finally { C = saved; } }, pc);

test("profilo: Scudo, Assorbire Elementi, Schivata Prodigiosa, Deviare Proiettili, Protezione, Parata e Risposta; Parata dei mostri", async ({ page }) => {
  await open(page, "characters");
  const wiz = await prof(page, { cls: "Wizard", mag: { Wizard: { cants: [], spl: ["Shield", "Absorb Elements"], sec: [] } } });
  expect(wiz.react).toEqual({ shield: { pool: "slots", lv: 1 }, absorb: { pool: "slots", lv: 1 } });
  expect(wiz.missing).not.toContain("Scudo");
  const rog = await prof(page, { cls: "Rogue", level: 5 });
  expect(rog.react).toEqual({ uncanny: 1 });
  const monk = await prof(page, { cls: "Monk", level: 5 });
  expect(monk.react).toEqual({ deflect: 3 + 5 });
  const prot = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Protection"] }, gear: { armor: "Chain Mail", shield: true, weapons: ["Longsword"], inv: "" } });
  expect(prot.react).toEqual({ protect: 1 });
  expect(prot.missing).not.toContain("Protezione (stile)");
  const noShield = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Protection"] } });
  expect(noShield.react).toBeUndefined();
  expect(noShield.missing).toContain("Protezione (stile)");
  const bm = await prof(page, { cls: "Fighter", subclass: "Battle Master", level: 3, copts: { "manv@Fighter": ["Parry", "Riposte", "Trip Attack"] } });
  expect(bm.react).toEqual({ parryMan: 3, riposte: 1 });
  expect(bm.missing.some(m => /Parata|Risposta/.test(m))).toBe(false);

  await page.goto("/encounters/index.html"); await page.waitForTimeout(250);
  const cap = await page.evaluate(() => monsterProfile(MONSTERS.find(m => m.n === "Bandit Captain")));
  expect(cap.react).toEqual({ parry: 2 });
  expect(cap.missing).not.toContain("Parata (reazione)");
});

const unit = (name, o = {}) => Object.assign({ name, ac: 15, hpM: 1e6, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: le reazioni cambiano i danni subiti come previsto", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "r", maxRounds: 10 }, opts) }, 0, 400);
    const taken = (party, enemies, opts) => run(party, enemies, opts).units.pc0.taken / 4000;
    const base = taken([a.pc], [a.hitter]);
    const sh = run([a.wizard], [a.hitter]), shNone = taken([a.wizard], [a.hitter], { resources: "none" });
    const unc = taken([a.rogue], [a.hitter]), defl = taken([a.monk], [a.archer]);
    const prot = run([a.pc, a.protector], [a.hitter], { monTarget: "weak" });
    const parry = run([a.pc], [a.parrier]);
    const ripo = run([a.bm], [a.hitter]);
    const reb = run([a.tiefling], [a.hitter]);
    return { base, shield: sh.units.pc0.taken / 4000, shUses: sh.units.pc0.res.shield, shNone, unc, defl,
      protTaken: prot.units.pc0.taken / 4000, protUses: prot.units.pc1.res.protect || 0,
      parryDealt: parry.units.pc0.dealt / 4000, parries: parry.units.mon0.res.parry || 0,
      ripo: ripo.units.pc0.res.riposte || 0, ripoDealt: ripo.units.pc0.dealt, rebuke: reb.units.pc0.uses.hr || 0, rebDealt: reb.units.pc0.dealt };
  }, {
    pc: unit("Eroe", { actions: [atk("w", 5, "", 1, "slashing")] }),
    hitter: unit("Bruto", { actions: [atk("c", 7, "", 10, "bludgeoning", { from: "monster" })] }),
    archer: unit("Arciere", { actions: [atk("c", 7, "", 10, "piercing", { from: "monster", range: "ranged" })] }),
    wizard: unit("Mago", { pools: { slots: [4, 3] }, react: { shield: { pool: "slots", lv: 1 } }, actions: [atk("w", 5, "", 1, "slashing")] }),
    rogue: unit("Ladro", { react: { uncanny: 1 }, actions: [atk("w", 5, "", 1, "slashing")] }),
    monk: unit("Monaco", { react: { deflect: 8 }, actions: [atk("w", 5, "", 1, "slashing")] }),
    protector: unit("Protettore", { hpM: 2e6, react: { protect: 1 }, actions: [] }),
    parrier: unit("Capitano", { react: { parry: 2 }, actions: [] }),
    bm: unit("Maestro", { pools: { sup: 4 }, maneuvers: { die: "1d8" }, react: { riposte: 1 }, actions: [atk("w", 5, "", 1, "slashing")] }),
    tiefling: unit("Tiefling", { pools: { pact: { n: 2, lv: 1 } }, actions: [{ id: "hr", name: "Rimprovero Infernale", cost: "reaction", kind: "save", save: "dex", dc: 13, half: true,
      uses: { pool: "pact", lv: 1 }, dmg: [{ d: "", b: 11, t: "fire" }], targets: 1 }] }),
  });
  /* +7 contro CA 15: colpisce il 65% per 10 danni */
  expect(Math.abs(r.base - 6.5)).toBeLessThan(0.3);
  expect(r.shield).toBeLessThan(r.base - 1);         // Scudo trasforma molti colpi in mancati, finché ci sono slot
  expect(r.shUses / 400).toBeGreaterThan(2);         // solo quando +5 basta: totale 15-19, circa un attacco su quattro
  expect(Math.abs(r.shNone - r.base)).toBeLessThan(0.4);   // «Prudente»: niente slot per Scudo
  expect(Math.abs(r.unc - r.base / 2)).toBeLessThan(0.35); // un colpo a round: dimezzato
  expect(r.defl).toBeLessThan(2);                          // 10 − (1d10+8): quasi sempre 0
  expect(r.protTaken).toBeLessThan(r.base * 0.85);         // svantaggio al Bruto
  expect(r.protUses / 400).toBeGreaterThan(5);
  expect(r.parries / 400).toBeGreaterThan(0.5);            // +2 CA quando basta
  expect(r.ripo / 400).toBeGreaterThan(2);                 // dadi di superiorità permettendo
  expect(r.rebuke / 400).toBe(2);                          // due slot del patto
});
