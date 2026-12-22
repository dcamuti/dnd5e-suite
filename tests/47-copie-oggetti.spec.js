// Schede PG: più copie dello stesso oggetto, ognuna con il suo potenziamento; le schede salvate prima delle copie restano valide.
const { test, expect, open } = require("./helpers");

test("due copie della stessa arma, armatura e scudo hanno potenziamenti separati", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    localStorage.clear();
    const out = {};
    C = Object.assign(newChar(), { race: "Human", cls: "Monk", level: 5, name: "Brom", base: { str: 15, dex: 13, con: 13, int: 13, wis: 13, cha: 13 },
      gear: { armor: "Chain Mail", shield: true, weapons: ["Longsword", "Mace"], inv: "" } });
    buildSheet();
    const f = finalScores(), acts = () => combatProfile(C).actions.filter(a => /^w:/.test(a.id)).map(a => [a.id, a.name, a.toHit, !!a.magic]);
    gearAdd("w", "Longsword"); gearSetPlus("w", "Longsword#2", 1); gearAdd("w", "Mace");
    out.weapons = C.gear.weapons.slice(); out.acts = acts();
    out.sheet = (document.getElementById("sheet").textContent.match(/Spada Lunga( \+1)?/g) || []).length > 1;
    out.stun = combatProfile(C).actions.filter(a => /^w:Mace/.test(a.id)).map(a => a.stun);      // arma da monaco: vale anche per la copia
    out.panel = (() => { openGearModal(); const t = [...document.querySelectorAll("#gearBody .gear-nm b")].map(b => b.textContent); closeGearModal(); return t; })();
    gearAdd("a", "Chain Mail"); gearSetPlus("a", "Chain Mail#2", 2); out.ac0 = acOf(f); gearEquip("a", "Chain Mail#2"); out.ac1 = acOf(f); out.bagA = C.gear.own.armors.slice();
    gearAdd("s", "Shield"); gearSetPlus("s", "Shield#2", 1); gearEquip("s", "Shield#2"); out.ac2 = acOf(f); out.bagS = C.gear.own.shields.slice();
    /* esclusa dal simulatore una sola copia; il riferimento sopravvive a salvataggio e riapertura */
    cbToggle("w:Longsword"); cbToggle("w:Mace#2");
    saveChar(); const id = C.id; C = newChar(); loadChar(id);
    out.reload = { gear: JSON.parse(JSON.stringify(C.gear)), acts: acts().map(a => a[0]), name: gearName("w", "Longsword#2") };
    gearRemove("w", "Longsword"); out.removed = { w: C.gear.weapons.slice(), plus: C.gear.plus["w:Longsword#2"] };
    gearAdd("w", "Longsword"); out.again = { w: C.gear.weapons.slice(), plus: gearPlus("w", "Longsword"), acts: acts().map(a => a[0]) };
    return out;
  });
  expect(r.weapons).toEqual(["Longsword", "Mace", "Longsword#2", "Mace#2"]);
  expect(r.acts).toEqual([["w:Longsword", "Spada Lunga", 6, false], ["w:Mace", "Mazza", 6, false], ["w:Longsword#2", "Spada Lunga +1", 7, true], ["w:Mace#2", "Mazza", 6, false]]);
  expect(r.sheet).toBe(true);
  expect(r.stun).toEqual([1, 1]);
  expect(r.panel).toEqual(["Cotta di Maglia", "Scudo", "Spada Lunga", "Mazza", "Spada Lunga +1", "Mazza"]);
  expect([r.ac0, r.ac1, r.ac2]).toEqual([18, 20, 21]);
  expect(r.bagA).toEqual(["Chain Mail"]);
  expect(r.bagS).toEqual(["Shield"]);
  expect(r.reload.gear).toMatchObject({ armor: "Chain Mail#2", shield: "Shield#2", weapons: ["Longsword", "Mace", "Longsword#2", "Mace#2"],
    plus: { "w:Longsword#2": 1, "a:Chain Mail#2": 2, "s:Shield#2": 1 } });
  expect(r.reload.acts).toEqual(["w:Mace", "w:Longsword#2"]);
  expect(r.reload.name).toBe("Spada Lunga +1");
  expect(r.removed).toEqual({ w: ["Mace", "Longsword#2", "Mace#2"], plus: 1 });
  expect(r.again).toEqual({ w: ["Mace", "Longsword#2", "Mace#2", "Longsword"], plus: 0, acts: ["w:Mace", "w:Longsword#2", "w:Longsword"] });
});

test("schede vecchie invariate, riferimenti doppi o inventati sistemati al caricamento", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    const load = gear => { C = Object.assign(newChar(), { race: "Human", cls: "Fighter", level: 1, name: "Brom", gear }); sanitizeChar(); return JSON.parse(JSON.stringify(C.gear)); };
    const out = {
      old: load({ armor: "Chain Mail", shield: true, weapons: ["Longsword"], inv: "corda" }),
      old2: load({ armor: "Plate", shield: "Shield", weapons: ["Longsword"], inv: "", own: { armors: ["Leather"], shields: [], weapons: ["Dagger"] }, plus: { "w:Longsword": 1, "a:Leather": 2 } }),
      dup: load({ armor: "None", shield: false, weapons: ["Dagger", "Dagger"], inv: "", own: { armors: [], shields: [], weapons: ["Dagger"] }, plus: { "w:Dagger": 1 } }),
      fake: load({ armor: "Boh#2", shield: "Boh#3", weapons: ["Boh#2", "Dagger#x", "Dagger#7"], inv: "" }),
    };
    /* un homebrew il cui nome finisce con #2 non viene scambiato per una copia */
    WEAPONS.push(["Dagger#2", "Pugnale Gemello", "2d4 perf.", "m", 1, "", "HB"]);
    out.hb = [gearObj("w", "Dagger#2")[1], gearNewRef("w", "Dagger", new Set(["Dagger"]))]; WEAPONS.pop();
    return out;
  });
  expect(r.old).toEqual({ armor: "Chain Mail", shield: true, weapons: ["Longsword"], inv: "corda" });
  expect(r.old2).toEqual({ armor: "Plate", shield: "Shield", weapons: ["Longsword"], inv: "", own: { armors: ["Leather"], shields: [], weapons: ["Dagger"] }, plus: { "w:Longsword": 1, "a:Leather": 2 } });
  expect(r.dup).toMatchObject({ weapons: ["Dagger", "Dagger#2"], own: { weapons: ["Dagger#3"] }, plus: { "w:Dagger": 1, "w:Dagger#2": 1, "w:Dagger#3": 1 } });
  expect(r.fake).toMatchObject({ armor: "None", shield: false, weapons: ["Dagger#7"] });
  expect(r.hb).toEqual(["Pugnale Gemello", "Dagger#3"]);
});
