// Schede PG: equipaggiare, riporre e potenziare armi e armature (+1…+3); modifica di armi, armature e scudi homebrew.
const { test, expect, open } = require("./helpers");

test("equipaggiamento: zaino, potenziamenti su CA, colpire e danni, profilo di combattimento", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    localStorage.clear();
    C = newChar();
    Object.assign(C, { race: "Human", cls: "Fighter", level: 1, method: "manual", base: { str: 16, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, name: "Brom",
      gear: { armor: "Chain Mail", shield: true, weapons: ["Longsword"], inv: "" } });
    buildSheet();
    const f = finalScores(), pb = prof(totLevel()), ls = WEAPONS.find(w => w[0] === "Longsword"), out = {};
    out.ac0 = acOf(f); out.atk0 = wpnAttack(ls, f, pb);
    gearSetPlus("w", "Longsword", 1); gearSetPlus("a", "Chain Mail", 2); gearSetPlus("s", "Shield", 1);
    gearSetPlus("w", "Longsword", 9);                                  // oltre +3 si ferma a +3
    out.capped = gearPlus("w", "Longsword"); gearSetPlus("w", "Longsword", 1);
    out.ac1 = acOf(f); out.atk1 = wpnAttack(ls, f, pb);
    const cb = combatProfile(C), a = cb.actions.find(x => x.id === "w:Longsword");
    out.cb = { ac: cb.ac, toHit: a.toHit, b: a.dmg[0].b, name: a.name };
    out.sheet = $("sheet").textContent.includes("Spada Lunga +1");
    gearAdd("a", "Plate"); out.bag = C.gear.own.armors.slice();          // un'armatura già indossata: la nuova va nello zaino
    gearEquip("a", "Plate"); out.swap = { armor: C.gear.armor, bag: C.gear.own.armors.slice(), ac: acOf(f) };
    gearUnequip("s", "Shield"); out.noShield = { shield: C.gear.shield, ac: acOf(f) };
    gearUnequip("w", "Longsword"); out.noWpn = { w: C.gear.weapons.slice(), bag: C.gear.own.weapons.slice() };
    ["Dagger", "Handaxe", "Javelin", "Mace", "Club"].forEach(n => gearAdd("w", n));
    out.max = { w: C.gear.weapons.length, bag: C.gear.own.weapons.slice() };
    gearRemove("w", "Longsword"); out.removed = { bag: C.gear.own.weapons.slice(), plus: "w:Longsword" in C.gear.plus };
    /* salvataggio e riapertura: zaino e potenziamenti restano, i valori non validi no */
    C.gear.plus["a:Fake"] = 2; C.gear.plus["a:Chain Mail"] = "7"; C.gear.own.armors.push("Inesistente");
    saveChar(); const id = C.id; C = newChar(); loadChar(id);
    out.reload = { bag: C.gear.own.armors.slice(), plus: Object.assign({}, C.gear.plus) };
    return out;
  });
  expect(r.ac0).toBe(18);                                   // Cotta di Maglia 16 + Scudo 2
  expect(r.atk0).toMatchObject({ th: 5, dm: 3, plus: 0 });
  expect(r.capped).toBe(3);
  expect(r.ac1).toBe(21);                                   // +2 armatura, +1 scudo
  expect(r.atk1).toMatchObject({ th: 6, dm: 4, plus: 1 });
  expect(r.cb).toEqual({ ac: 21, toHit: 6, b: 4, name: "Spada Lunga +1" });
  expect(r.sheet).toBe(true);
  expect(r.bag).toEqual(["Plate"]);
  expect(r.swap).toEqual({ armor: "Plate", bag: ["Chain Mail"], ac: 21 });   // Armatura Completa 18 + Scudo +1 (3)
  expect(r.noShield).toEqual({ shield: false, ac: 18 });
  expect(r.noWpn).toEqual({ w: [], bag: ["Longsword"] });
  expect(r.max.w).toBe(4);
  expect(r.max.bag).toEqual(["Longsword", "Club"]);
  expect(r.removed).toEqual({ bag: ["Club"], plus: false });
  expect(r.reload.bag).toEqual(["Chain Mail"]);
  expect(r.reload.plus).toEqual({ "a:Chain Mail": 3, "s:Shield": 1 });
});

test("homebrew: armi, armature e scudi si modificano senza cambiare nome", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    localStorage.clear();
    const g = id => document.getElementById(id), out = {};
    openHbModal();
    g("hbwName").value = "Falce Runica"; g("hbwDie").value = "1d10"; g("hbwType").value = "necr."; g("hbwFin").checked = true;
    g("hbwVers").checked = true; g("hbwVersDie").value = "1d12"; g("hbwRange").value = "6/18"; g("hbwBonus").value = "1d4 fuoco"; g("hbwNote").value = "brilla al buio";
    hbAddWeapon();
    hbEdit("weapons", "Falce Runica");
    out.form = { ro: g("hbwName").readOnly, die: g("hbwDie").value, type: g("hbwType").value, fin: g("hbwFin").checked, vers: g("hbwVersDie").value,
      range: g("hbwRange").value, bonus: g("hbwBonus").value, note: g("hbwNote").value };
    g("hbwName").value = "Altro nome"; g("hbwDie").value = "2d6"; g("hbwIt").value = "Falce delle Rune"; hbAddWeapon();
    out.weapons = HB.weapons.map(w => [w.n, w.it, w.dmg]);
    out.table = WEAPONS.find(w => w[0] === "Falce Runica")[2];
    out.reset = { ro: g("hbwName").readOnly, name: g("hbwName").value, btn: g("hbwBtn").textContent };
    g("hbaName").value = "Corazza Drago"; g("hbaCat").value = "heavy"; g("hbaAc").value = "17"; hbAddArmor();
    hbEdit("armors", "Corazza Drago"); out.aCat = g("hbaCat").value; g("hbaAc").value = "19"; hbAddArmor();
    g("hbshName").value = "Egida"; g("hbshBonus").value = "3"; hbAddShield();
    hbEdit("shields", "Egida"); g("hbshBonus").value = "4"; hbAddShield();
    hbEdit("shields", "Egida"); g("hbshBonus").value = "1"; hbEditEnd();   // annullata: nulla cambia
    out.armor = HB.armors.map(a => [a.n, a.ac]); out.shield = HB.shields.map(s => [s.n, s.bonus]);
    out.saved = JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /homebrew/.test(k)))).shields.map(s => s.bonus);
    out.editLinks = document.querySelectorAll("#hbList a[title='Modifica']").length;
    closeHbModal();
    return out;
  });
  expect(r.form).toEqual({ ro: true, die: "1d10", type: "necr.", fin: true, vers: "1d12", range: "6/18", bonus: "+1d4 fuoco", note: "brilla al buio" });
  expect(r.weapons).toEqual([["Falce Runica", "Falce delle Rune", "2d6 necr."]]);
  expect(r.table).toBe("2d6 necr.");
  expect(r.reset).toEqual({ ro: false, name: "", btn: "Aggiungi arma" });
  expect(r.aCat).toBe("heavy");
  expect(r.armor).toEqual([["Corazza Drago", 19]]);
  expect(r.shield).toEqual([["Egida", 4]]);
  expect(r.saved).toEqual([4]);
  expect(r.editLinks).toBe(3);
});

test("un'arma potenziata è magica nel simulatore; Percezione passiva con Maestria nella scheda da telefono", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    const pc = plus => Object.assign(newChar(), { race: "Human", cls: "Rogue", level: 3, name: "Lia", base: { str: 10, dex: 16, con: 12, int: 10, wis: 12, cha: 10 },
      skills: ["Perception"], expertise: ["Perception"], gear: { armor: "Leather", shield: false, weapons: ["Rapier"], inv: "", plus } });
    const out = { base: combatProfile(pc({})), plus: combatProfile(pc({ "w:Rapier": 1 })), pp: partyStats(pc({})).pp };
    C = pc({}); buildSheet();
    const box = () => [...document.querySelectorAll("#sheet .cbox")].find(b => b.textContent.includes("Percezione passiva"));
    out.wide = !box();                                     // schermo largo: scheda a pagine
    return out;
  });
  await page.setViewportSize({ width: 412, height: 915 }); await page.waitForFunction(() => !SHEET_MQ.matches);   // in WebKit la misura arriva un attimo dopo
  const phone = await page.evaluate(() => { buildSheet(); return [...document.querySelectorAll("#sheet .cbox")].find(b => b.textContent.includes("Percezione passiva")).querySelector(".cv").textContent; });
  expect(r.wide).toBe(true);
  expect(r.pp).toBe(15);                                   // 10 + Sag 1 + 2 × competenza
  expect(phone).toBe("15");
  const act = cb => cb.actions.find(a => a.id === "w:Rapier");
  expect(act(r.base).magic).toBeUndefined();
  expect(act(r.plus).magic).toBe(true);
  /* lo stesso profilo nel motore degli Incontri: la resistenza alle armi non magiche vale solo per lo stocco normale */
  await open(page, "encounters");
  const dealt = await page.evaluate(([base, plus]) => {
    const E = SIM_ENGINE();
    const foe = res => ({ name: "Bersaglio", ac: 12, hpM: 1e7, init: 0, saves: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, res, imm: [], vul: [], pools: {}, setup: [], missing: [], actions: [] });
    const run = (cb, res) => E.runMany({ party: [cb], enemies: [foe(res)], opts: { seed: "m", maxRounds: 20 } }, 0, 100).units.pc0.dealt;
    return { base: run(base, []), baseRes: run(base, ["piercing:nm"]), plus: run(plus, []), plusRes: run(plus, ["piercing:nm"]) };
  }, [r.base, r.plus]);
  expect(dealt.baseRes).toBeLessThan(dealt.base * .6);
  expect(dealt.plus).toBeGreaterThan(0);
  expect(dealt.plusRes).toBe(dealt.plus);
});
