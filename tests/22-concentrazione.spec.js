// Concentrazione e incantesimi di controllo: profilo dei PG e simulatore.
const { test, expect, open } = require("./helpers");

const prof = (page, pc) => page.evaluate(pc => { const saved = C;
  C = Object.assign({ race: "Human", sub: null, level: 5, method: "pb", base: { str: 10, dex: 14, con: 14, int: 15, wis: 15, cha: 15 },
    flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "Leather", shield: false, weapons: [], inv: "" }, hpMode: "avg" }, pc);
  try { return combatProfile(C); } finally { C = saved; } }, pc);
const act = (cb, id) => cb.actions.find(a => a.id === id);

test("profilo: controllo, aure, Benedizione, azioni dei turni successivi, concentrazione e Incantatore da Guerra", async ({ page }) => {
  await open(page, "characters");
  const cl = await prof(page, { cls: "Cleric", level: 5, feat: "War Caster", mag: { Cleric: { cants: [], spl: ["Bless", "Hold Person", "Spirit Guardians", "Spiritual Weapon"], sec: [] } } });
  expect(act(cl, "s:Bless")).toMatchObject({ kind: "buff", targets: 3, conc: 1, conds: [{ c: "blessed", dur: "turn" }] });
  expect(act(cl, "s:Hold Person")).toMatchObject({ kind: "save", save: "wis", dc: 14, targets: 1, conc: 1, dmg: [],
    conds: [{ c: "paralyzed", dur: "save", only: "humanoid" }] });
  expect(act(cl, "s:Spirit Guardians")).toMatchObject({ kind: "aura", save: "wis", half: true, targets: 3, conc: 1, dmg: [{ d: "3d8", t: "radiant" }] });
  expect(act(cl, "s:Spiritual Weapon")).toMatchObject({ kind: "attack", cost: "bonus", sets: "sweapon", dmg: [{ d: "1d8", b: 3, t: "force" }] });
  expect(act(cl, "s:Spiritual Weapon:f")).toMatchObject({ cost: "bonus", needs: "sweapon" });
  expect(act(cl, "s:Spiritual Weapon:f").uses).toBeUndefined();
  expect(cl.concAdv).toBe(1);
  expect(cl.missing).not.toContain("Incantatore da Guerra");
  for (const n of ["Benedizione", "Blocca Persone", "Guardiani Spirituali", "Arma Spirituale"]) expect(cl.missing).not.toContain(n);

  const wiz = await prof(page, { cls: "Wizard", level: 5, mag: { Wizard: { cants: [], spl: ["Web", "Hypnotic Pattern", "Flaming Sphere"], sec: [] } } });
  expect(act(wiz, "s:Web").conds).toEqual([{ c: "restrained", dur: "escape", escape: 14 }]);
  expect(act(wiz, "s:Hypnotic Pattern")).toMatchObject({ targets: 4, conds: [{ c: "incapacitated", dur: "conc" }] });
  expect(act(wiz, "s:Flaming Sphere:f")).toMatchObject({ kind: "save", cost: "bonus", needs: "fsphere" });
  /* upcast di Blocca Persone con gli slot del patto: un bersaglio in più per livello */
  const wl = await prof(page, { cls: "Warlock", level: 5, mag: { Warlock: { cants: [], spl: ["Hold Person"], sec: [] } } });
  expect(act(wl, "s:Hold Person").targets).toBe(2);
  const text = await page.evaluate(a => cbActionText(a), act(cl, "s:Hold Person"));
  expect(text).toContain("concentrazione");
  expect(text).toContain("paralizza");
});

const unit = (name, o = {}) => Object.assign({ name, ac: 12, hpM: 1e6, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: paralisi a concentrazione che finisce con i danni, aura, solo umanoidi, Benedizione", async ({ page }) => {
  await open(page, "encounters");
  const holdP = { id: "hp", name: "Blocca Persone", cost: "action", kind: "save", save: "wis", dc: 100, targets: 1, conc: 1, dmg: [], uses: { pool: "slots", lv: 2 },
    conds: [{ c: "paralyzed", dur: "save", only: "humanoid" }] };
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "k", maxRounds: 10 }, opts) }, 0, 300);
    const hold = run([a.caster], [a.orc]), beast = run([a.caster], [a.bear]), hit = run([a.blesserWeak], [a.bigHitter]);
    const aura = run([a.priest], [a.dummy, a.dummy2]);
    const bless = run([a.blesser, a.fighter], [a.dummy]), noBless = run([a.fighter], [a.dummy]);
    const ex = E.example({ party: [a.blesserWeak], enemies: [a.bigHitter], opts: { seed: "k", maxRounds: 6 } }).log;
    return { orcActs: hold.units.mon0.uses.c || 0, orcPar: hold.units.mon0.conds.paralyzed || 0, bearPar: beast.units.mon0.conds.paralyzed || 0,
      lost: hit.units.pc0.res.concLost || 0, ex, auraDealt: aura.units.pc0.dealt / 300,
      fighterBless: bless.units.pc1.dealt / 3000, fighterNo: noBless.units.pc0.dealt / 3000 };
  }, {
    caster: unit("Chierico", { pools: { slots: [4, 3] }, saves: { con: -10 }, actions: [holdP] }),
    orc: unit("Orco", { tp: "umanoide (orco)", saves: { wis: 0 }, actions: [atk("c", 5, "", 1, "slashing", { from: "monster" })] }),
    bear: unit("Orso", { tp: "bestia", actions: [atk("c", 5, "", 1, "slashing", { from: "monster" })] }),
    bigHitter: unit("Gigante", { tp: "gigante", actions: [atk("c", 30, "", 30, "slashing", { from: "monster" })] }),
    blesserWeak: unit("Benedicente", { saves: { con: -10 }, pools: { slots: [4] }, actions: [{ id: "bl", name: "Benedizione", cost: "action", kind: "buff", targets: 3, conc: 1,
      uses: { pool: "slots", lv: 1 }, dmg: [], conds: [{ c: "blessed", dur: "turn" }] }] }),
    priest: unit("Sacerdote", { pools: { slots: [4, 3, 2] }, actions: [{ id: "sg", name: "Guardiani Spirituali", cost: "action", kind: "aura", save: "wis", dc: 100, half: true,
      targets: 3, conc: 1, uses: { pool: "slots", lv: 3 }, dmg: [{ d: "", b: 10, t: "radiant" }] }] }),
    dummy: unit("Bersaglio 1"), dummy2: unit("Bersaglio 2"),
    blesser: unit("Benedicente", { pools: { slots: [2] }, actions: [{ id: "bl", name: "Benedizione", cost: "action", kind: "buff", targets: 3, conc: 1, uses: { pool: "slots", lv: 1 },
      dmg: [], conds: [{ c: "blessed", dur: "turn" }] }] }),
    fighter: unit("Guerriero", { actions: [atk("w", 2, "", 1, "slashing")] }),
  });
  /* paralizzato al primo TS (CD 100) e tenuto finché dura la concentrazione: l'orco agisce al massimo una volta */
  expect(r.orcPar / 300).toBe(1);
  expect(r.orcActs / 300).toBeLessThanOrEqual(1);
  expect(r.bearPar).toBe(0);   // solo umanoidi
  /* il gigante colpisce per 30: chi ha Cos -10 perde la concentrazione (e la riprende al turno dopo, finché ha slot) */
  expect(r.lost).toBeGreaterThan(0);
  expect(r.ex.some(l => /perde la concentrazione/.test(l))).toBe(true);
  /* aura su entrambi i bersagli dal round dopo: 10 a testa per round, per ~9 round */
  expect(r.auraDealt).toBeGreaterThan(160);
  /* Benedizione: +1d4 al tiro, +2 contro CA 12 equivale a +2,5 → da 0,55 a 0,675 circa */
  expect(r.fighterBless).toBeGreaterThan(r.fighterNo * 1.15);
});
