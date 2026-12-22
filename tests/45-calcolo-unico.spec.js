// Schede PG: scheda a pagine, scheda da telefono, riepilogo e profilo di combattimento mostrano gli stessi valori (sheetStats, attackList).
const { test, expect, open } = require("./helpers");

test("per ogni classe tutte le viste danno gli stessi numeri", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await open(page, "characters");
  const bad = await page.evaluate(() => {
    const out = [], num = s => parseInt(String(s).replace("−", "-"), 10);
    CLASSES.forEach(c => [1, 5, 11, 20].forEach(level => {
      C = Object.assign(newChar(), { race: "Human", cls: c.n, level, name: "Prova", bg: "Sage", base: { str: 13, dex: 15, con: 14, int: 12, wis: 16, cha: 8 },
        skills: ["Perception", "Stealth"], expertise: ["Perception"] });
      const S = sheetStats(), st = partyStats(C), cb = combatProfile(C), say = (k, a, b) => { if (a !== b) out.push(`${c.n} ${level} ${k}: ${a} / ${b}`); };
      buildSheet();
      const phone = document.createElement("div"); phone.innerHTML = document.getElementById("sheet").innerHTML;
      const paper = document.createElement("div"); paper.innerHTML = printSheetBuild({});
      const box = l => [...phone.querySelectorAll(".cbox")].find(b => b.querySelector(".cl").textContent.startsWith(l)).querySelector(".cv").textContent;
      const stat = l => [...paper.querySelectorAll(".ps-stat")].find(b => b.textContent.includes(l)).querySelector(".ps-sv").textContent;
      say("CA telefono", num(box("CA")), S.ac); say("CA pagine", num(stat("CA")), S.ac); say("CA riepilogo", st.ac, S.ac); say("CA profilo", cb.ac, S.ac);
      say("PF telefono", num(box("Punti Ferita")), S.hp); say("PF riepilogo", st.hpM, S.hp); say("PF profilo", cb.hpM, S.hp);
      say("Iniziativa telefono", num(box("Iniziativa")), S.init); say("Iniziativa pagine", num(stat("Iniziativa")), S.init); say("Iniziativa profilo", cb.init, S.init);
      say("Passiva telefono", num(box("Percezione passiva")), S.passive("Perception")); say("Passiva riepilogo", st.pp, S.passive("Perception"));
      say("Passiva pagine", num(paper.querySelector(".ps-wide .ps-pv").textContent), S.passive("Perception"));
      const lines = [...phone.querySelectorAll(".sh-line")].map(l => l.textContent), rows = [...paper.querySelectorAll(".ps-row")].map(l => l.textContent);
      ABILS.forEach(a => { say("TS profilo " + a, cb.saves[a], S.saves[a].v); say("TS telefono " + a, lines.includes(ABIL_IT[a] + fm(S.saves[a].v)), true);
        say("TS pagine " + a, rows.some(x => x.trim() === fm(S.saves[a].v) + " " + ABIL_IT[a]), true); });
      Object.keys(SKILLS).forEach(k => say("Abilità pagine " + k, rows.some(x => x.trim().startsWith(fm(S.skills[k].v) + " " + skN(k) + " (")), true));
      attackList(S.f, S.pb).forEach(at => { const a = cb.actions.find(x => x.id === "w:" + at.key);
        say("Attacco telefono " + at.key, lines.some(x => x.startsWith(at.name) && x.includes(fm(at.th) + " · ")), true);
        if (a) { say("Colpire " + at.key, a.toHit, at.th); say("Danni " + at.key, a.dmg[0].b, at.dm); } });
    }));
    return out;
  });
  expect(bad).toEqual([]);
});

test("Duellare vale anche per i trucchetti con l'arma e non per i colpi senz'armi", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    const pc = o => combatProfile(Object.assign(newChar(), { race: "Human", level: 5, name: "Prova", base: { str: 15, dex: 13, con: 13, int: 13, wis: 13, cha: 13 } }, o));
    const sty = on => on ? { "fstyle@Fighter": ["Dueling"] } : {};
    const b = (cb, id) => cb.actions.find(a => a.id === id).dmg[0].b;
    const ek = on => pc({ cls: "Fighter", subclass: "Eldritch Knight", copts: sty(on), mag: { Fighter: { cants: ["Booming Blade"], spl: [], sec: [] } }, gear: { armor: "Chain Mail", shield: true, weapons: ["Longsword"], inv: "" } });
    const mk = on => pc({ cls: "Monk", multi: [{ n: "Fighter", lv: 1, sub: null }], copts: sty(on), gear: { armor: "None", shield: false, weapons: ["Shortsword"], inv: "" } });
    const d = (f, id) => b(f(true), id) - b(f(false), id);
    /* senza armi equipaggiate: attacchi tipici della classe, con gli stessi stili e la proprietà accurata */
    const rogue = pc({ cls: "Rogue", gear: { armor: "Leather", shield: false, weapons: [], inv: "" } }).actions.find(a => a.id === "w:Rapier");
    return { sword: d(ek, "w:Longsword"), boom: d(ek, "s:Booming Blade"), short: d(mk, "w:Shortsword"), fist: d(mk, "f:unarmed"), rogue: { abil: rogue.abil, fin: rogue.fin, sneak: rogue.dmg.some(x => x.sneak) } };
  });
  expect(r).toEqual({ sword: 2, boom: 2, short: 2, fist: 0, rogue: { abil: "dex", fin: true, sneak: true } });
});
