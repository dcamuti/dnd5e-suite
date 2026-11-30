// Condizioni, vantaggio e svantaggio: riconoscimento nel bestiario e effetti nel simulatore.
const { test, expect, open } = require("./helpers");

test("bestiario: condizioni inflitte da attacchi e TS, con durata, TS e prese", async ({ page }) => {
  await open(page, "encounters");
  const r = await page.evaluate(() => {
    const p = n => monsterProfile(MONSTERS.find(m => m.n === n)), a = (cb, nm) => cb.actions.find(x => x.name === nm);
    return { ghoul: a(p("Ghoul"), "Artigli").conds, wolf: a(p("Wolf"), "Morso").conds, frog: a(p("Giant Frog"), "Morso").conds,
      net: a(p("Kuo-toa"), "Rete"), scare: a(p("Scarecrow"), "Sguardo Terrificante"), centi: a(p("Giant Centipede"), "Morso").conds,
      elk: a(p("Elk"), "Zoccoli").conds, spit: a(p("Gibbering Mouther"), "Sputo Accecante") };
  });
  expect(r.ghoul).toEqual([{ c: "paralyzed", save: { ab: "con", dc: 10 }, dur: "save" }]);
  expect(r.wolf).toEqual([{ c: "prone", save: { ab: "str", dc: 11 }, dur: "stand" }]);
  expect(r.frog).toEqual([{ c: "restrained", escape: 11, dur: "escape" }]);
  expect(r.net).toMatchObject({ kind: "attack", dmg: [], conds: [{ c: "restrained", escape: 10, dur: "escape" }] });
  expect(r.scare).toMatchObject({ kind: "save", save: "wis", dc: 11, dmg: [] });
  expect(r.scare.conds.map(c => [c.c, c.dur])).toEqual([["paralyzed", "turn"], ["frightened", "turn"]]);
  expect(r.centi).toBeUndefined();   // avvelenato e paralizzato solo se il veleno lo porta a 0 PF
  expect(r.elk).toBeUndefined();     // "un bersaglio prono" è un requisito, non un effetto
  expect(r.spit).toMatchObject({ kind: "save", save: "dex", dmg: [], recharge: 5, conds: [{ c: "blinded", dur: "turn" }] });
});

const unit = (name, o = {}) => Object.assign({ name, ac: 15, hpM: 1e6, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: paralisi (turni persi, critici in mischia), Attacco Irruento, Pugno Stordente, immunità", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "c", maxRounds: 10 }, opts) }, 0, 400);
    const par = run([a.pc], [a.ghoul]);
    const reck = run([a.barb], [a.hitter]);
    const stun = run([a.monk], [a.ogre]), stunImm = run([a.monk], [a.ogreImm]), stunNone = run([a.monk], [a.ogre], { resources: "none" });
    const ex = E.example({ party: [a.pc], enemies: [a.ghoul], opts: { seed: "c", maxRounds: 4 } }).log;
    return { pcUses: par.units.pc0.uses.w || 0, parCount: par.units.pc0.conds.paralyzed, ghoulDealt: par.units.mon0.dealt / (400 * 10),
      barbHit: reck.units.pc0.dealt / (400 * 10), hitterHit: reck.units.mon0.dealt / (400 * 10),
      ogreUses: stun.units.mon0.uses.c || 0, ogreImmUses: stunImm.units.mon0.uses.c || 0, kiNone: stunNone.units.pc0.res.ki || 0,
      stunned: stun.units.mon0.conds.stunned || 0, ex };
  }, {
    pc: unit("Eroe", { actions: [atk("w", 5, "", 1, "slashing")] }),
    ghoul: unit("Ghoul", { actions: [atk("claw", 30, "1d4", 0, "slashing", { from: "monster", conds: [{ c: "paralyzed", save: { ab: "con", dc: 100 }, dur: "save" }] })] }),
    barb: unit("Barbaro", { actions: [atk("w", 5, "", 1, "slashing", { reck: 1 })] }),
    hitter: unit("Bruto", { actions: [atk("c", 5, "", 1, "bludgeoning", { from: "monster" })] }),
    monk: unit("Monaco", { pools: { ki: 99 }, stun: { dc: 100 }, actions: [atk("f:unarmed", 30, "", 1, "bludgeoning", { stun: 1 })] }),
    ogre: unit("Ogre", { actions: [atk("c", 5, "", 1, "bludgeoning", { from: "monster" })] }),
    ogreImm: unit("Ogre", { condImm: ["stordito"], actions: [atk("c", 5, "", 1, "bludgeoning", { from: "monster" })] }),
  });
  /* paralizzato al primo colpo e per sempre (TS impossibile): al massimo un'azione, poi solo critici (1d4 ×2 = 5 di media) */
  expect(r.pcUses / 400).toBeLessThanOrEqual(1);
  expect(r.parCount / 400).toBe(1);
  expect(r.ghoulDealt).toBeGreaterThan(4.4);
  expect(r.ex.some(l => /paralizzato e perde il turno/.test(l))).toBe(true);
  /* vantaggio con +5 contro CA 15: 1-(0,45)² ≈ 0,80; dal secondo round anche il Bruto attacca il barbaro con vantaggio */
  expect(Math.abs(r.barbHit - 0.7975)).toBeLessThan(0.03);
  expect(r.hitterHit).toBeGreaterThan(0.74);
  /* stordito fino alla fine del turno dopo del monaco: l'ogre perde quasi tutti i turni */
  expect(r.ogreUses / 400).toBeLessThan(1.2);
  expect(r.stunned / 400).toBeGreaterThan(0.95);   // contato una volta: poi il monaco lo rinnova a ogni turno
  expect(r.ogreImmUses / 400).toBeGreaterThan(9.5);
  expect(r.kiNone).toBe(0);
});

test("simulatore: prese (ci si libera a inizio turno, svantaggio intanto), prono e Dardo Guidato", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "g", maxRounds: 10 }, opts) }, 0, 400);
    const free = run([a.pc], [a.dummy]), grab = run([a.pc], [a.frog]), trip = run([a.tripper], [a.dummy]), guide = run([a.cleric], [a.dummy]);
    return { free: free.units.pc0.dealt / 4000, grabbed: grab.units.pc0.dealt / 4000, restrained: grab.units.pc0.conds.restrained,
      prone: trip.units.mon0.conds.prone || 0, tripHit: trip.units.pc0.dealt / 4000, guided: guide.units.mon0.conds.guided || 0 };
  }, {
    pc: unit("Eroe", { saves: { str: -5 }, actions: [atk("w", 5, "", 1, "slashing")] }),
    dummy: unit("Bersaglio", { saves: { str: -20 } }),
    frog: unit("Rana", { actions: [atk("bite", 30, "", 0, "piercing", { from: "monster", conds: [{ c: "restrained", escape: 30, dur: "escape" }] })] }),
    tripper: unit("Maestro", { pools: { sup: 99 }, maneuvers: { die: "1d8", dmg: true, precision: false, dc: 15, trip: true, menacing: false }, actions: [atk("w", 5, "", 1, "slashing", { repeat: 2 })] }),
    cleric: unit("Chierico", { actions: [atk("gb", 5, "", 1, "radiant", { from: "spell", range: "ranged", conds: [{ c: "guided", dur: "turn" }] })] }),
  });
  expect(r.restrained / 400).toBeGreaterThan(0.9);
  expect(r.grabbed).toBeLessThan(r.free * 0.75);   // trattenuto e senza speranza di liberarsi: svantaggio
  expect(r.prone / 400).toBeGreaterThan(5);
  expect(r.guided / 400).toBeGreaterThan(4);
});

test("profilo: Attacco Irruento, Pugno Stordente con la sua CD, Dardo Guidato e manovre con effetto", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    const pc = o => { const saved = C; C = Object.assign({ race: "Human", sub: null, method: "pb", base: { str: 15, dex: 15, con: 14, int: 10, wis: 15, cha: 10 },
      flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "None", shield: false, weapons: ["Greataxe", "Shortbow"], inv: "" }, hpMode: "avg" }, o);
      try { return combatProfile(C); } finally { C = saved; } };
    const barb = pc({ cls: "Barbarian", level: 2 }), monk = pc({ cls: "Monk", level: 5, gear: { armor: "None", shield: false, weapons: ["Quarterstaff"], inv: "" } });
    const cler = pc({ cls: "Cleric", level: 1, mag: { Cleric: { cants: [], spl: ["Guiding Bolt"], sec: [] } } });
    return { reck: barb.actions.find(a => a.id === "w:Greataxe").reck, reckBow: barb.actions.find(a => a.id === "w:Shortbow").reck,
      stun: monk.stun, stunActs: monk.actions.filter(a => a.stun).map(a => a.id).sort(), gb: cler.actions.find(a => a.id === "s:Guiding Bolt").conds,
      txt: cbActionText(barb.actions.find(a => a.id === "w:Greataxe")) };
  });
  expect(r.reck).toBe(1);
  expect(r.reckBow).toBeUndefined();
  expect(r.stun).toEqual({ dc: 8 + 3 + 3 });   // Sag 16 (+3), competenza +3
  expect(r.stunActs).toEqual(["f:flurry", "f:ma_bonus", "f:unarmed", "w:Quarterstaff"]);
  expect(r.gb).toEqual([{ c: "guided", dur: "turn" }]);
  expect(r.txt).toContain("Attacco Irruento");
});
