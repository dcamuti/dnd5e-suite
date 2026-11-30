// Pacchetti di classe del profilo di combattimento (Schede PG) e loro effetto nel simulatore (Incontri).
const { test, expect, open } = require("./helpers");

const withPc = (page, pc, fn) => page.evaluate(([pc, fn]) => {
  const saved = C; C = Object.assign({ race: "Human", sub: null, level: 1, method: "pb", base: { str: 15, dex: 15, con: 14, int: 10, wis: 12, cha: 15 },
    flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "Chain Mail", shield: false, weapons: [], inv: "" }, hpMode: "avg" }, pc);
  try { return new Function("return (" + fn + ")()")(); } finally { C = saved; }
}, [pc, fn.toString()]);
const prof = (page, pc) => withPc(page, pc, () => combatProfile(C));
const act = (cb, id) => cb.actions.find(a => a.id === id);

test("Guerriero: stili Arcieria, Duellare, Armi Possenti e Difesa; Campione; Azione Impetuosa e Recupero Energie", async ({ page }) => {
  await open(page, "characters");
  const arch = await prof(page, { cls: "Fighter", subclass: "Champion", level: 15, copts: { "fstyle@Fighter": ["Archery"] },
    gear: { armor: "Chain Mail", shield: false, weapons: ["Longbow", "Longsword"], inv: "" } });
  expect(act(arch, "w:Longbow").toHit).toBe(act(arch, "w:Longsword").toHit + 2 - 0);   // For e Des uguali: +2 solo all'arco
  expect(act(arch, "w:Longbow").critOn).toBe(18);
  expect(arch.pools).toMatchObject({ surge: 1, secondWind: 1 });
  expect(act(arch, "f:second_wind")).toMatchObject({ cost: "bonus", kind: "heal", self: 1, dmg: [{ d: "1d10", b: 15, t: "" }] });
  expect(arch.missing.some(m => /Campione/.test(m))).toBe(false);

  const duel = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Dueling"] }, gear: { armor: "Chain Mail", shield: true, weapons: ["Longsword", "Greatsword"], inv: "" } });
  expect(act(duel, "w:Longsword").dmg[0].b - act(duel, "w:Greatsword").dmg[0].b).toBe(2);

  const gwf = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Great Weapon Fighting"] }, gear: { armor: "Chain Mail", shield: false, weapons: ["Greatsword", "Longsword", "Rapier"], inv: "" } });
  expect(act(gwf, "w:Greatsword").dmg[0]).toMatchObject({ d: "2d6", gwf: 1 });
  expect(act(gwf, "w:Longsword").dmg[0]).toMatchObject({ d: "1d10", gwf: 1 });   // versatile a due mani
  expect(act(gwf, "w:Rapier").dmg[0].gwf).toBeUndefined();

  const ac = await withPc(page, { cls: "Fighter", level: 1, gear: { armor: "Chain Mail", shield: false, weapons: [], inv: "" } }, () => {
    const f = finalScores(), a = acOf(f); C.copts = { "fstyle@Fighter": ["Defense"] }; return [a, acOf(f)]; });
  expect(ac[1] - ac[0]).toBe(1);
  const other = await prof(page, { cls: "Fighter", level: 1, copts: { "fstyle@Fighter": ["Protection"] } });
  expect(other.missing).toContain("Protezione (stile)");
});

test("Barbaro, Ladro, Paladino e Monaco", async ({ page }) => {
  await open(page, "characters");
  const barb = await prof(page, { cls: "Barbarian", level: 9, gear: { armor: "None", shield: false, weapons: ["Greataxe", "Shortbow"], inv: "" } });
  expect(barb.pools.rage).toBe(4);
  expect(act(barb, "f:rage")).toMatchObject({ cost: "bonus", kind: "setup", sets: "rage", uses: { pool: "rage" } });
  expect(act(barb, "w:Greataxe").dmg[1]).toMatchObject({ b: 3, when: "rage" });
  expect(act(barb, "w:Greataxe").critDice).toBe(1);
  expect(act(barb, "w:Shortbow").dmg.length).toBe(1);
  expect(barb.resWhen.rage).toEqual(["bludgeoning", "piercing", "slashing"]);

  const rog = await prof(page, { cls: "Rogue", level: 5, gear: { armor: "Leather", shield: false, weapons: ["Rapier", "Club", "Shortbow"], inv: "" } });
  expect(act(rog, "w:Rapier").dmg[1]).toMatchObject({ d: "3d6", sneak: 1 });
  expect(act(rog, "w:Shortbow").dmg[1]).toMatchObject({ d: "3d6", sneak: 1 });
  expect(act(rog, "w:Club").dmg.length).toBe(1);

  const pal = await prof(page, { cls: "Paladin", level: 11, gear: { armor: "Plate", shield: true, weapons: ["Longsword", "Javelin"], inv: "" } });
  expect(act(pal, "w:Longsword").smite).toBe(1);
  expect(act(pal, "w:Longsword").dmg[1]).toEqual({ d: "1d8", b: 0, t: "radiant" });

  const monk = await prof(page, { cls: "Monk", level: 11, gear: { armor: "None", shield: false, weapons: ["Quarterstaff"], inv: "" } });
  expect(act(monk, "w:Quarterstaff").dmg[0].d).toBe("1d8");
  expect(act(monk, "f:unarmed")).toMatchObject({ cost: "action", repeat: 2, magic: true, dmg: [{ d: "1d8", b: 3, t: "bludgeoning" }] });
  expect(act(monk, "f:flurry")).toMatchObject({ cost: "bonus", repeat: 2, uses: { pool: "ki" } });
  expect(monk.pools.ki).toBe(11);
});

test("Warlock: Deflagrazione Agonizzante, Lama Assetata, Bevivita, Sortilegio; Ranger: Marchio del Cacciatore", async ({ page }) => {
  await open(page, "characters");
  const wl = await prof(page, { cls: "Warlock", subclass: "The Fiend", level: 12, mag: { Warlock: { cants: ["Eldritch Blast"], spl: ["Hex"], sec: [] } },
    copts: { "boon@Warlock": ["Pact of the Blade"], "invoc@Warlock": ["Agonizing Blast", "Thirsting Blade", "Lifedrinker"] },
    gear: { armor: "Leather", shield: false, weapons: ["Longsword"], inv: "" } });
  const eb = act(wl, "s:Eldritch Blast");
  expect(eb.dmg[0]).toMatchObject({ d: "1d10", b: 3 });   // Car 16 (+3)
  expect(eb.dmg[1]).toMatchObject({ d: "1d6", t: "necrotic", when: "hex" });
  expect(act(wl, "w:Longsword").repeat).toBe(2);
  expect(act(wl, "w:Longsword").dmg).toEqual(expect.arrayContaining([{ d: "", b: 3, t: "necrotic" }, { d: "1d6", b: 0, t: "necrotic", when: "hex" }]));
  expect(act(wl, "s:Hex")).toMatchObject({ cost: "bonus", kind: "setup", sets: "hex", uses: { pool: "pact", lv: 5 } });
  expect(wl.missing).not.toContain("Sortilegio");
  const text = await page.evaluate(a => cbActionText(a), eb);
  expect(text).toContain("con Sortilegio");

  const rg = await prof(page, { cls: "Ranger", level: 5, mag: { Ranger: { cants: [], spl: ["Hunter's Mark"], sec: [] } }, gear: { armor: "Leather", shield: false, weapons: ["Longbow"], inv: "" } });
  expect(act(rg, "s:Hunter's Mark")).toMatchObject({ kind: "setup", sets: "hm", uses: { pool: "slots", lv: 1 } });
  expect(act(rg, "w:Longbow").dmg[1]).toMatchObject({ d: "1d6", t: "piercing", when: "hm" });
});

/* ---- simulatore ---- */
const unit = (name, o = {}) => Object.assign({ name, ac: 10, hpM: 30, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
  res: [], imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] }, o);
const atk = (id, toHit, d, b, t, o = {}) => Object.assign({ id, name: id, cost: "action", kind: "attack", from: "weapon", range: "melee", toHit, dmg: [{ d, b, t }], repeat: 1 }, o);
const dummy = (o = {}) => unit("Bersaglio", Object.assign({ ac: 10, hpM: 1e7 }, o));
const sim = (page, fn, arg) => page.evaluate(([f, a]) => new Function("E", "a", "return (" + f + ")(E,a)")(SIM_ENGINE(), a), [fn.toString(), arg]);
const per = (r, k = "pc0") => r.units[k].dealt / (r.n * 20);

test("simulatore: ira, attacco furtivo, Punizione Divina, critico ampliato, Armi Possenti", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "p", maxRounds: 20 }, opts) }, 0, 300);
    const rage = run([a.barb], [a.dummy]), noRage = run([a.barbNoRage], [a.dummy]);
    const sneakAlone = run([a.rogue], [a.dummy]), sneakAlly = run([a.rogue, a.ally], [a.dummy]);
    const smBal = run([a.pal], [a.dummy]), smAll = run([a.pal], [a.dummy], { resources: "all" }), smNone = run([a.pal], [a.dummy], { resources: "none" });
    const champ = run([a.champ], [a.dummy]), gwf = run([a.gwf], [a.dummy]);
    const hitBarb = run([a.mob], [a.barbTank]);
    return { rage: per(rage), noRage: per(noRage), rageUses: rage.units.pc0.res.rage, sneakAlone: per(sneakAlone), sneakAlly: per(sneakAlly),
      smBal: smBal.units.pc0.res.smite || 0, smAll: smAll.units.pc0.res.smite || 0, smNone: smNone.units.pc0.res.smite || 0,
      champ: per(champ), gwf: per(gwf), taken: hitBarb.units.mon0.taken / (300 * 20), mobDealt: hitBarb.units.pc0.dealt };
    function per(x, k = "pc0") { return x.units[k].dealt / (x.n * 20); }
  }, {
    dummy: dummy(),
    barb: unit("Barbaro", { pools: { rage: 3 }, resWhen: { rage: ["slashing"] }, actions: [
      { id: "f:rage", name: "Ira", cost: "bonus", kind: "setup", sets: "rage", uses: { pool: "rage" }, dmg: [], repeat: 1 },
      atk("w", 30, "", 5, "slashing", { dmg: [{ d: "", b: 5, t: "slashing" }, { d: "", b: 2, t: "slashing", when: "rage" }] })] }),
    barbNoRage: unit("Barbaro", { actions: [atk("w", 30, "", 5, "slashing", { dmg: [{ d: "", b: 5, t: "slashing" }, { d: "", b: 2, t: "slashing", when: "rage" }] })] }),
    rogue: unit("Ladro", { actions: [atk("w", 30, "", 1, "piercing", { dmg: [{ d: "", b: 1, t: "piercing" }, { d: "", b: 10, t: "piercing", sneak: 1 }], repeat: 2 })] }),
    ally: unit("Alleato", { actions: [] }),
    pal: unit("Paladino", { pools: { slots: [4, 3] }, actions: [atk("w", 30, "", 1, "slashing", { smite: 1 })] }),
    champ: unit("Campione", { actions: [atk("w", 30, "1d6", 0, "slashing", { critOn: 19 })] }),
    gwf: unit("Armi Possenti", { actions: [atk("w", 30, "", 0, "slashing", { dmg: [{ d: "1d6", b: 0, t: "slashing", gwf: 1 }] })] }),
    mob: unit("Picchiatore", { actions: [atk("w", 30, "", 10, "slashing")] }),
    barbTank: unit("Barbaro", { side: "mon", hpM: 1e7, pools: { rage: 3 }, resWhen: { rage: ["slashing"] }, actions: [
      { id: "f:rage", name: "Ira", cost: "bonus", kind: "setup", sets: "rage", uses: { pool: "rage" }, dmg: [], repeat: 1 }] }),
  });
  /* colpisce il 95%: 7 con l'ira contro 5 senza */
  expect(r.rageUses / 300).toBe(1);
  expect(Math.abs(r.rage - 0.95 * 7)).toBeLessThan(0.25);
  expect(Math.abs(r.noRage - 0.95 * 5)).toBeLessThan(0.15);
  /* furtivo: solo con un alleato in piedi, una volta per turno (2 attacchi: almeno uno colpisce quasi sempre) */
  expect(Math.abs(r.sneakAlone - 0.95 * 2)).toBeLessThan(0.15);
  expect(r.sneakAlly - r.sneakAlone).toBeGreaterThan(9.5);
  expect(r.sneakAlly - r.sneakAlone).toBeLessThan(10.2);
  /* Punizione: 7 slot; «Prudente» mai, «Equilibrato» solo sui critici, «A tutto gas» finché ci sono slot */
  expect(r.smNone).toBe(0);
  expect(r.smAll / 300).toBe(7);
  expect(r.smBal / 300).toBeGreaterThan(0.5);
  expect(r.smBal / 300).toBeLessThan(1.6);
  /* critico con 19-20: 0,85×3,5 + 0,10×7 = 3,675 */
  expect(Math.abs(r.champ - 3.675)).toBeLessThan(0.15);
  /* Armi Possenti su 1d6: media 4,17 (contro 3,5) × 0,95 colpi, critici a parte */
  expect(r.gwf).toBeGreaterThan(3.9);
  /* in ira il bersaglio dimezza i danni taglienti: 10 → 5 */
  expect(Math.abs(r.taken - 0.95 * 5)).toBeLessThan(0.2);
});

test("simulatore: Azione Impetuosa, Recupero Energie, Raffica di Colpi e preparazioni con slot (Sortilegio)", async ({ page }) => {
  await open(page, "encounters");
  const r = await sim(page, (E, a) => {
    const run = (party, enemies, opts = {}) => E.runMany({ party, enemies, opts: Object.assign({ seed: "q", maxRounds: 10 }, opts) }, 0, 200);
    const f = run([a.fighter], [a.brute]), m = run([a.monk], [a.dummy]), mNone = run([a.monk], [a.dummy], { resources: "none" });
    const w = run([a.warlock], [a.dummy]), wNone = run([a.warlock], [a.dummy], { resources: "none" });
    return { surge: f.units.pc0.res.surge, sw: f.units.pc0.res.secondWind || 0, ki: m.units.pc0.res.ki, kiNone: mNone.units.pc0.res.ki || 0,
      flurry: m.units.pc0.uses["f:flurry"], hexPact: w.units.pc0.pact, hexNone: wNone.units.pc0.pact,
      dmgHex: w.units.pc0.dealt / 2000, dmgNoHex: wNone.units.pc0.dealt / 2000 };
  }, {
    dummy: dummy(),
    fighter: unit("Guerriero", { hpM: 40, pools: { surge: 1, secondWind: 1 }, actions: [atk("w", 30, "", 5, "slashing"),
      { id: "f:second_wind", name: "Recupero Energie", cost: "bonus", kind: "heal", self: 1, targets: 1, uses: { pool: "secondWind" }, dmg: [{ d: "1d10", b: 5, t: "" }], repeat: 1 }] }),
    brute: unit("Bruto", { ac: 10, hpM: 1e7, actions: [atk("c", 30, "", 5, "bludgeoning", { from: "monster" })] }),
    monk: unit("Monaco", { pools: { ki: 3 }, actions: [atk("f:unarmed", 30, "", 4, "bludgeoning", { repeat: 2 }),
      atk("f:ma_bonus", 30, "", 4, "bludgeoning", { cost: "bonus" }), atk("f:flurry", 30, "", 4, "bludgeoning", { cost: "bonus", repeat: 2, uses: { pool: "ki" } })] }),
    warlock: unit("Warlock", { pools: { pact: { n: 2, lv: 3 } }, actions: [
      { id: "s:Hex", name: "Sortilegio", cost: "bonus", kind: "setup", sets: "hex", uses: { pool: "pact", lv: 3 }, dmg: [], repeat: 1 },
      { id: "eb", name: "Deflagrazione", cost: "action", kind: "attack", from: "spell", toHit: 30, repeat: 2, dmg: [{ d: "", b: 5, t: "force" }, { d: "", b: 3, t: "necrotic", when: "hex" }] }] }),
  });
  expect(r.surge / 200).toBe(1);
  expect(r.sw / 200).toBe(1);   // il Bruto lo porta sotto metà PF in ogni combattimento
  expect(r.ki / 200).toBe(3);
  expect(r.flurry / 200).toBe(3);
  expect(r.kiNone).toBe(0);
  expect(r.hexPact / 200).toBe(1);   // un solo lancio: resta attivo
  expect(r.hexNone).toBe(0);
  expect(r.dmgHex).toBeGreaterThan(r.dmgNoHex + 4);
});
