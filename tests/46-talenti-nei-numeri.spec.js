// Talenti e privilegi che cambiano i numeri: Resiliente, Vigile, Osservatore, Mobile, Factotum, Anima di Diamante.
const { test, expect, open } = require("./helpers");

test("talenti e privilegi entrano in scheda, riepilogo e profilo di combattimento", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    const val = o => { const d = Object.assign(newChar(), { race: "Human", cls: "Fighter", level: 5, name: "Prova", bg: "Sage", base: { str: 13, dex: 13, con: 13, int: 13, wis: 13, cha: 13 } }, o);
      C = JSON.parse(JSON.stringify(d)); const S = sheetStats(), st = partyStats(C), cb = combatProfile(C);
      return { init: S.init, stInit: st.init, cbInit: cb.init, spd: S.spd, cbSpd: cb.spd, pp: st.pp, pins: st.pins, pinv: st.pinv, saves: ABILS.map(a => S.saves[a].v), cbSaves: ABILS.map(a => cb.saves[a]),
        arcana: S.skills.Arcana.v, acro: S.skills.Acrobatics.v, str: S.check.str, missing: cb.missing }; };
    /* Umano 14 ovunque: modificatore +2; competenza +3 al 5° livello */
    const feat = (n, a) => val({ asi: [{ type: "feat", feat: n, featAbil: a || null }] });
    return { base: val({}), alert: feat("Alert"), obs: feat("Observant", "int"), mob: feat("Mobile"), res: feat("Resilient", "wis"), raz: val({ feat: "Resilient", featAbil: "dex" }),
      bard1: val({ cls: "Bard", level: 1 }), bard: val({ cls: "Bard" }), bard9: val({ cls: "Bard", level: 9 }), bardAlert: val({ cls: "Bard", asi: [{ type: "feat", feat: "Alert" }] }),
      multi: val({ multi: [{ n: "Bard", lv: 2, sub: null }] }), monk13: val({ cls: "Monk", level: 13 }), monk14: val({ cls: "Monk", level: 14 }) };
  });
  const same = x => { expect(x.stInit).toBe("+" + x.init); expect(x.cbInit).toBe(x.init); expect(x.cbSpd).toBe(x.spd); expect(x.cbSaves).toEqual(x.saves); };
  Object.values(r).forEach(same);
  expect(r.base).toMatchObject({ init: 2, spd: 30, pp: 12, pinv: 12, saves: [5, 2, 5, 2, 2, 2], acro: 2, str: 2 });
  expect(r.alert.init).toBe(7);
  expect(r.obs).toMatchObject({ pp: 17, pinv: 17, pins: 12 });
  expect(r.mob.spd).toBe(40);
  expect(r.res.saves).toEqual([5, 2, 5, 2, 5, 2]);
  expect(r.raz.saves).toEqual([5, 5, 5, 2, 2, 2]);
  /* Factotum: metà competenza (per difetto) solo senza competenza; non ai TS */
  expect(r.bard1).toMatchObject({ init: 2, acro: 2, str: 2 });
  expect(r.bard).toMatchObject({ init: 3, acro: 3, str: 3, arcana: 5, pp: 13, saves: [2, 5, 2, 2, 2, 5] });
  expect(r.bard9).toMatchObject({ init: 4, acro: 4, arcana: 6 });
  expect(r.bardAlert.init).toBe(8);
  expect(r.multi).toMatchObject({ init: 3, saves: [5, 2, 5, 2, 2, 2] });
  expect(r.monk13.saves).toEqual([7, 7, 2, 2, 2, 2]);
  expect(r.monk14.saves).toEqual([7, 7, 7, 7, 7, 7]);
  /* il simulatore non li segnala più come non simulati; Mobile sì, per gli attacchi di opportunità */
  expect(r.alert.missing).not.toContain("Vigile");
  expect(r.res.missing).not.toContain("Resiliente");
  expect(r.mob.missing).toContain("Mobile");
});

test("la scheda da telefono segna Factotum e i talenti applicati", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await open(page, "characters");
  const t = await page.evaluate(() => {
    C = Object.assign(newChar(), { race: "Human", cls: "Bard", level: 5, name: "Prova", bg: "Sage", base: { str: 13, dex: 13, con: 13, int: 13, wis: 13, cha: 13 }, asi: [{ type: "feat", feat: "Resilient", featAbil: "con" }] });
    buildSheet(); return document.getElementById("sheet").textContent;
  });
  expect(t).toContain("½ = Factotum");
  expect(t).toContain("+1 Costituzione, competenza nei TS su Costituzione (applicato)");
});
