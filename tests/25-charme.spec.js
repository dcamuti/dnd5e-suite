// Charme e dominazione: lettura dal bestiario, profilo dei PG, effetti nel simulatore. Nomi italiani degli incantesimi.
const { test, expect, open } = require("./helpers");

const mp = (page, n) => page.evaluate(n => monsterProfile(MONSTERS.find(m => m.n === n)), n);
const byName = (cb, n) => cb.actions.find(a => a.name === n);

test("bestiario: charme, dominazione, azioni contro chi è affascinato, vantaggio ai TS", async ({ page }) => {
  await open(page, "encounters");
  const suc = await mp(page, "Incubus/Succubus");
  expect(byName(suc, "Ammaliare").conds).toEqual([{ c: "dominated", save: { ab: "wis", dc: 15 }, dur: "day", dmgSave: 1, only: "humanoid", immSave: 1 }]);
  expect(byName(suc, "Bacio Assorbente")).toMatchObject({ kind: "save", vsCond: "charmed", targets: 1 });
  const abo = await mp(page, "Aboleth");
  expect(byName(abo, "Asservire").conds[0]).toMatchObject({ c: "dominated", dmgSave: 1 });
  expect(byName(abo, "Assorbire Psiche")).toMatchObject({ kind: "auto", cost: "legendary", legCost: 2, vsCond: "charmed", drain: 1 });
  const harpy = await mp(page, "Harpy");
  expect(byName(harpy, "Canto Ammaliatore")).toMatchObject({ targets: 99, conds: [{ c: "charmed", incap: 1, dmgSave: 1, immSave: 1, only: "humanoid,giant" }] });
  const dry = await mp(page, "Dryad");
  expect(byName(dry, "Ammaliare Fata").conds[0]).toMatchObject({ c: "charmed", harmEnds: 1, only: "humanoid,beast" });
  expect((await mp(page, "Cultist")).condAdv).toEqual(["frightened", "charmed"]);
  /* incantesimi: nomi italiani, Dominare Mostri del Mind Flayer */
  const mf = await mp(page, "Mind Flayer");
  expect(byName(mf, "Dominare Mostri")).toMatchObject({ kind: "save", save: "wis", dc: 15, conc: 1, uses: { perDay: 1 } });
  expect(byName(await mp(page, "Lich"), "Palla di Fuoco")).toBeTruthy();
});

test("nomi italiani: uno per ogni incantesimo simulato, uguale a quello delle Schede PG", async ({ page }) => {
  await open(page, "characters");
  const bad = await page.evaluate(() => Object.keys(SPELL_COMBAT).filter(k => !SPELL_IT[k] || SPELL_IT[k] !== (SPELL_DET[k] || [])[0]));
  expect(bad).toEqual([]);
});

test("schede: Retaggio Fatato e Dominare Persone", async ({ page }) => {
  await open(page, "characters");
  const prof = pc => page.evaluate(pc => { const saved = C;
    C = Object.assign({ race: "Human", sub: null, level: 9, cls: "Wizard", method: "pb", base: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 },
      flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "", shield: false, weapons: ["Dagger"], inv: "" }, hpMode: "avg" }, pc);
    try { return combatProfile(C); } finally { C = saved; } }, pc);
  expect((await prof({ race: "Half-Elf" })).condAdv).toEqual(["charmed"]);
  expect((await prof({})).condAdv).toBeUndefined();
  const wiz = await prof({ mag: { Wizard: { cants: [], spl: ["Dominate Person"], sec: [] } } });
  expect(wiz.actions.find(a => a.id === "s:Dominate Person")).toMatchObject({ kind: "save", save: "wis", conc: 1,
    conds: [{ c: "dominated", dur: "day", only: "humanoid", dmgSave: 1 }], uses: { pool: "slots", lv: 5 } });
});

const unit = (name, o = {}) => Object.assign({ name, ac: 15, hpM: 1e6, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, b, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d: "", b, t: "slashing" }], repeat: 1 }, o);
const spell = (id, c, o = {}) => Object.assign({ id, name: id, from: "monster", cost: "action", kind: "auto", dmg: [], repeat: 1, targets: 1, conds: [Object.assign({ c, dur: "day" }, o)] });
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);

test("simulatore: affascinato non attacca chi l'ha ammaliato, il dominato cambia parte", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "ch", maxRounds: 5 }, opts) }, 0, 200);
    const charm = run([a.hero], [a.charmer]);
    const dom = run([a.hero, a.mate], [a.dominator]);
    const domEx = E.example({ party: [a.hero, a.mate], enemies: [a.dominator], opts: { seed: "ch", maxRounds: 3 } }).log.join("\n");
    const dmgSave = E.example({ party: [a.hero, a.blaster], enemies: [a.weakDom], opts: { seed: "ch", maxRounds: 3 } }).log.join("\n");
    const harm = E.example({ party: [a.hero], enemies: [a.charmer2, a.hitter], opts: { seed: "ch", maxRounds: 2 } }).log.join("\n");
    const advN = run([a.target], [a.saveCharm], { maxRounds: 1 }).units.pc0.conds.charmed || 0;
    const advY = run([a.elf], [a.saveCharm], { maxRounds: 1 }).units.pc0.conds.charmed || 0;
    const drain = run([a.hero, a.mate], [a.drainer]);
    const noVictim = run([a.hero], [a.drainOnly]);
    return { charmDealt: charm.units.pc0.dealt, domTaken: dom.units.pc0.taken + dom.units.pc1.taken, domEx, dmgSave, harm, advN, advY,
      drainUses: drain.units.mon0.uses.dr || 0, noVictimUses: noVictim.units.mon0.uses.dr || 0 };
  }, {
    hero: unit("Eroe", { actions: [atk("w", 30, 10)] }),
    mate: unit("Compagno", { actions: [atk("w", 30, 10)] }),
    /* un'area che prende anche il compagno dominato */
    blaster: unit("Mago", { actions: [{ id: "fb", name: "Palla di Fuoco", from: "spell", cost: "action", kind: "save", save: "dex", dc: 99, targets: 2, repeat: 1, dmg: [{ d: "", b: 5, t: "fire" }] }] }),
    target: unit("Bersaglio"), elf: unit("Elfo", { condAdv: ["charmed"] }),
    charmer: unit("Vampiro", { init: 50, actions: [spell("ch", "charmed")] }),
    charmer2: unit("Driade", { init: 50, actions: [spell("ch", "charmed", { harmEnds: 1 })] }),
    hitter: unit("Bruto", { init: 40, actions: [atk("c", 30, 1)] }),
    dominator: unit("Succube", { init: 50, actions: [spell("dom", "dominated", { only: "humanoid" })], pools: { dom: 1 } }),
    weakDom: unit("Cambion", { init: 50, actions: [Object.assign(spell("dom", "dominated", { dmgSave: 1, save: { ab: "wis", dc: -99 } }), { uses: { pool: "dom", perDay: 1 } })] }),
    saveCharm: unit("Arpia", { init: 50, actions: [{ id: "song", name: "Canto", from: "monster", cost: "action", kind: "save", save: "wis", dc: 11, dmg: [], repeat: 1, targets: 1, conds: [{ c: "charmed", dur: "day" }] }] }),
    drainer: unit("Aboleth", { init: 50, actions: [Object.assign(spell("dom", "dominated"), { uses: { pool: "dom", perDay: 1 } }),
      { id: "dr", name: "Assorbire Psiche", from: "monster", cost: "action", kind: "auto", vsCond: "charmed", drain: 1, targets: 1, repeat: 1, dmg: [{ d: "3d6", b: 0, t: "psychic" }] }] }),
    drainOnly: unit("Aboleth", { actions: [{ id: "dr", name: "Assorbire Psiche", from: "monster", cost: "action", kind: "auto", vsCond: "charmed", drain: 1, targets: 1, repeat: 1, dmg: [{ d: "3d6", b: 0, t: "psychic" }] }] }),
  });
  /* chi ammalia agisce per primo: l'eroe affascinato non lo attacca mai */
  expect(r.charmDealt).toBe(0);
  /* il nemico non fa danni: tutto quello che subiscono i PG viene dal compagno dominato */
  expect(r.domTaken).toBeGreaterThan(0);
  expect(r.domEx).toMatch(/è dominato\.\n\s+(Eroe|Compagno) ora combatte per Succube\./);
  expect(r.domEx).toMatch(/(Eroe|Compagno): w contro (Compagno|Eroe)/);
  /* TS sui danni: con CD impossibile da fallire si libera al primo colpo */
  expect(r.dmgSave).toMatch(/non è più dominato/);
  /* l'alleato di chi ammalia ferisce il bersaglio: il charme finisce */
  expect(r.harm).toMatch(/Bruto: c contro Eroe[^\n]*\n\s+Eroe non è più affascinato/);
  /* vantaggio al TS: circa metà delle volte affascinato senza, un quarto con */
  expect(r.advN / 200).toBeGreaterThan(.4);
  expect(r.advY / 200).toBeLessThan(.35);
  expect(r.drainUses).toBeGreaterThan(0);
  expect(r.noVictimUses).toBe(0);
});
