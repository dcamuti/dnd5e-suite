// Incantesimi dei mostri: lettura dal bestiario, Controincantesimo, Parole del Potere nel simulatore.
const { test, expect, open } = require("./helpers");

const mp = (page, n) => page.evaluate(n => monsterProfile(MONSTERS.find(m => m.n === n)), n);
const byId = (cb, id) => cb.actions.find(a => a.id === id);

test("bestiario: incantatori con slot, innati e reazioni", async ({ page }) => {
  await open(page, "encounters");
  const lich = await mp(page, "Lich");
  expect(lich.pools.slots).toEqual([4, 3, 3, 3, 3, 1, 1, 1, 1]);
  expect(lich.react).toEqual({ shield: { pool: "slots", lv: 1 }, counter: { pool: "slots", lv: 3, mod: 5 } });
  const fb = byId(lich, "sp:Fireball");
  expect(fb).toMatchObject({ kind: "save", save: "dex", dc: 20, half: true, splv: 3, uses: { pool: "slots", lv: 3 } });
  expect(fb.dmg[0].d).toBe("8d6");
  expect(byId(lich, "sp:Ray of Frost")).toMatchObject({ kind: "attack", toHit: 12 });
  expect(byId(lich, "sp:Ray of Frost").dmg[0].d).toBe("4d8");   /* incantatore di 18° livello */
  expect(byId(lich, "sp:Disintegrate").dmg[0]).toMatchObject({ d: "10d6", b: 40, t: "force" });
  expect(byId(lich, "sp:Power Word Kill").conds[0]).toMatchObject({ c: "killed", hpCap: 100 });
  expect(byId(lich, "sp:Power Word Stun").conds[0]).toMatchObject({ c: "stunned", hpCap: 150, dur: "save", save: { ab: "con", dc: 20 } });
  expect(lich.actions.find(a => a.name === "Trucchetto")).toMatchObject({ kind: "ref", ref: "sp:Ray of Frost" });
  expect(lich.missing).not.toContain("Incantesimi");
  const ns = lich.missing.find(m => m.startsWith("Incantesimi non simulati"));
  expect(ns).toContain("Plane Shift");
  expect(ns).not.toContain("Dominate Monster");   /* simulato: dominazione */
  expect(ns).not.toContain("Fireball");

  const aco = await mp(page, "Acolyte");
  expect(aco.pools.slots).toEqual([3]);
  expect(byId(aco, "sp:Sacred Flame")).toMatchObject({ kind: "save", save: "dex", dc: 12 });
  expect(byId(aco, "sp:Bless")).toMatchObject({ kind: "buff", uses: { pool: "slots", lv: 1 } });
  expect(byId(aco, "sp:Cure Wounds").dmg[0]).toMatchObject({ d: "1d8", b: 2 });

  const pf = await mp(page, "Pit Fiend");
  expect(byId(pf, "sp:Fireball").uses).toBeUndefined();            /* a volontà */
  expect(byId(pf, "sp:Wall of Fire")).toMatchObject({ kind: "aura", dc: 21, uses: { perDay: 3 } });
  expect(pf.pools["sp:Wall of Fire"]).toBe(3);

  const hag = await mp(page, "Night Hag");
  expect(byId(hag, "sp:Magic Missile")).toMatchObject({ kind: "auto", splv: 1 });
  /* nessuna CD nel blocco: niente errori, l'incantesimo resta tra i non simulati */
  const mephit = await mp(page, "Ice Mephit");
  expect(mephit.error).toBeFalsy();
  expect(mephit.missing.join()).toContain("Fog Cloud");
});

test("schede: Controincantesimo diventa una reazione", async ({ page }) => {
  await open(page, "characters");
  const cb = await page.evaluate(() => { const saved = C;
    C = { race: "Human", sub: null, level: 7, cls: "Wizard", method: "pb", base: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 },
      flexPick: [], asi: [], multi: [], mag: { Wizard: { cants: [], spl: ["Counterspell", "Fireball"], sec: [] } }, copts: {}, skills: [],
      gear: { armor: "", shield: false, weapons: ["Dagger"], inv: "" }, hpMode: "avg" };
    try { return combatProfile(C); } finally { C = saved; } });
  expect(cb.react.counter).toEqual({ pool: "slots", lv: 3, mod: 3 });
  expect(cb.missing.join()).not.toContain("Controincantesimo");
});

const unit = (name, o = {}) => Object.assign({ name, ac: 15, hpM: 200, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: Controincantesimo e Parole del Potere", async ({ page }) => {
  await open(page, "encounters");
  const prof = await page.evaluate(() => ({ lich: monsterProfile(MONSTERS.find(m => m.n === "Lich")) }));
  const fireball = { id: "fb", name: "Palla di Fuoco", from: "spell", cost: "action", kind: "save", save: "dex", dc: 15, half: true, targets: 1,
    splv: 3, dmg: [{ d: "8d6", b: 0, t: "fire" }], repeat: 1, uses: { pool: "slots", lv: 3 } };
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "c", maxRounds: 3 }, opts) }, 0, 200);
    const plain = run([a.target], [a.caster]), vs = run([a.counterer], [a.caster]);
    const pwk = run([a.weak], [a.killer]), pwkHigh = run([a.strong], [a.killer]);
    const lich = run([a.target, a.target, a.target, a.target], [a.lich], { maxRounds: 10 });
    const ex = E.example({ party: [a.counterer], enemies: [a.caster], opts: { seed: "c", maxRounds: 3 } });
    return { plainTaken: plain.units.pc0.taken, vsTaken: vs.units.pc0.taken, counters: vs.units.pc0.res.counter || 0,
      countered: vs.units.mon0.res.countered || 0, pwkDied: pwk.units.pc0.died, pwkHighDied: pwkHigh.units.pc0.died,
      lichUses: lich.units.mon0.uses, lichDealt: lich.units.mon0.dealt, log: ex.log.join("\n") };
  }, {
    target: unit("Bersaglio"),
    counterer: unit("Abiuratore", { pools: { slots: [0, 0, 3] }, react: { counter: { pool: "slots", lv: 3, mod: 4 } } }),
    caster: unit("Piromante", { pools: { slots: [0, 0, 3] }, actions: [fireball] }),
    killer: unit("Parola", { actions: [{ id: "pwk", name: "Parola del Potere Uccidere", from: "spell", cost: "action", kind: "auto", splv: 9,
      dmg: [], repeat: 1, conds: [{ c: "killed", dur: "turn", hpCap: 100 }] }] }),
    weak: unit("Fragile", { hpM: 80 }), strong: unit("Robusto", { hpM: 150 }),
    lich: prof.lich,
  });
  /* senza Controincantesimo le Palle di Fuoco colpiscono; con 3 slot di 3° livello ne vengono annullate 3 su 3 */
  expect(r.plainTaken).toBeGreaterThan(0);
  expect(r.counters).toBe(600);
  expect(r.countered).toBe(600);
  expect(r.vsTaken).toBe(0);
  expect(r.log).toContain("Controincantesimo (3°) su Palla di Fuoco — riuscito");
  /* Parola del Potere Uccidere: solo sotto i 100 PF */
  expect(r.pwkDied).toBe(200);
  expect(r.pwkHighDied).toBe(0);
  /* il Lich usa davvero i suoi incantesimi */
  expect(Object.keys(r.lichUses).filter(k => k.startsWith("sp:")).length).toBeGreaterThan(2);
  expect(r.lichDealt).toBeGreaterThan(0);
});
