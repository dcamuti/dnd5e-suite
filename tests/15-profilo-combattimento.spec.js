// Profilo di combattimento dei PG (Schede PG): numeri pronti per il simulatore degli Incontri, salvati come "cb" e "_combat".
const { test, expect, open, ls, setLs, TRAP, xss } = require("./helpers");
const fs = require("fs");

/* Ander Grimward: Umano Variante, Artefice (Artigliere) 12, INT 19 */
const ANDER = { race: "Human", sub: "Variant Human", cls: "Artificer", subclass: "Artillerist", level: 12, method: "array",
  base: { str: 8, dex: 15, con: 14, int: 13, wis: 12, cha: 10 }, pool: [15, 14, 13, 12, 10, 8], flexPick: ["str", "con"],
  skills: ["Perception", "Investigation"], bgPick: [], bg: "Cloistered Scholar", multi: [], copts: {}, expertise: [],
  mag: { Artificer: { cants: ["Ray of Frost", "Shocking Grasp", "Green-Flame Blade"], spl: ["Glyph of Warding", "Magic Weapon"], sec: [] } },
  feat: "Mage Slayer", featAbil: null, asi: [{ type: "asi2", a: "int" }, { type: "asi2", a: "int" }, { type: "asi2", a: "int" }],
  name: "Ander Grimward", gear: { armor: "Scale Mail", shield: true, weapons: ["Light Crossbow", "Dagger"], inv: "" },
  hpMode: "avg", id: "pc_ander_00000001" };
/* un PG minimo per provare classi e incantesimi (Umano: +1 a tutto, quindi INT e CAR 16) */
const pc = (cls, level, o = {}) => Object.assign({ race: "Human", sub: null, cls, level, method: "pb", base: { str: 15, dex: 14, con: 14, int: 15, wis: 12, cha: 15 },
  flexPick: [], asi: [], multi: [], mag: {}, skills: [], gear: { armor: "Leather", shield: false, weapons: ["Longsword"], inv: "" }, hpMode: "avg" }, o);
const prof = (page, d) => page.evaluate(x => combatProfile(x), d);
const act = (cb, id) => cb.actions.find(a => a.id === id);

test("Artefice Artigliere: armi, trucchetti con Arma da Fuoco Arcana, cannone e ciò che non è simulato", async ({ page }) => {
  await open(page, "characters");
  const cb = await prof(page, ANDER);
  expect([cb.ac, cb.hpM, cb.init, cb.spd]).toEqual([18, 87, 2, 30]);
  expect(cb.saves).toEqual({ str: -1, dex: 2, con: 6, int: 8, wis: 1, cha: 0 });
  expect(cb.pools).toEqual({ slots: [4, 3, 3], cannon: 1 });
  expect(cb.setup).toEqual(["cannon"]);
  const crossbow = act(cb, "w:Light Crossbow");
  expect([crossbow.toHit, crossbow.dmg, crossbow.repeat, crossbow.range]).toEqual([6, [{ d: "1d8", b: 2, t: "piercing" }], 1, "ranged"]);
  const ray = act(cb, "s:Ray of Frost");
  expect([ray.kind, ray.toHit, ray.dmg.map(d => d.d + ":" + d.t)]).toEqual(["attack", 8, ["3d8:cold", "1d8:cold"]]);
  expect(ray.dmg[1].once).toBe(1);
  /* trucchetto con arma: attacco con il pugnale + 2d8 al livello 12, senza Arma da Fuoco Arcana */
  expect(act(cb, "s:Green-Flame Blade").dmg.map(d => d.d)).toEqual(["1d4", "2d8"]);
  expect(act(cb, "f:cannon")).toMatchObject({ cost: "action", kind: "setup", sets: "cannon" });
  expect(act(cb, "f:cannon_ballista")).toMatchObject({ cost: "bonus", kind: "attack", toHit: 8, needs: "cannon", repeat: 1 });
  expect(act(cb, "f:cannon_ballista").dmg.map(d => d.d + ":" + d.t)).toEqual(["2d8:force", "1d8:force"]);
  expect(act(cb, "f:cannon_flame")).toMatchObject({ kind: "save", save: "dex", dc: 16, half: true, targets: 2 });
  expect(act(cb, "f:cannon_protector")).toMatchObject({ kind: "thp", targets: "allies", dmg: [{ d: "1d8", b: 4, t: "" }] });
  expect(cb.missing).toEqual(expect.arrayContaining(["Glifo di Interdizione", "Arma Magica", "Detonare il Cannone", "Ammazzamaghi"]));
  expect(cb.missing.some(m => /Artigliere/.test(m))).toBe(false);
});

test("Attacco Extra, scaling dei trucchetti, slot del warlock e incantesimi di livello", async ({ page }) => {
  await open(page, "characters");
  const rep = async (cls, lv, sub) => act(await prof(page, pc(cls, lv, { subclass: sub || null })), "w:Longsword").repeat;
  expect(await rep("Fighter", 4)).toBe(1);
  expect(await rep("Fighter", 5)).toBe(2);
  expect(await rep("Fighter", 11)).toBe(3);
  expect(await rep("Fighter", 20)).toBe(4);
  expect(await rep("Paladin", 5)).toBe(2);
  expect(await rep("Bard", 6, "College of Lore")).toBe(1);
  expect(await rep("Bard", 6, "College of Valor")).toBe(2);
  /* multiclasse: Attacco Extra non si somma */
  const mc = await prof(page, pc("Fighter", 5, { multi: [{ n: "Ranger", lv: 5 }] }));
  expect(act(mc, "w:Longsword").repeat).toBe(2);

  const wiz = await prof(page, pc("Wizard", 5, { mag: { Wizard: { cants: ["Fire Bolt"], spl: ["Fireball", "Magic Missile", "Shield"], sec: [] } } }));
  expect(act(wiz, "s:Fire Bolt").dmg[0]).toEqual({ d: "2d10", b: 0, t: "fire" });
  expect(act(wiz, "s:Fireball")).toMatchObject({ kind: "save", save: "dex", dc: 14, half: true, area: "sphere20", targets: 3, uses: { pool: "slots", lv: 3 } });
  expect(act(wiz, "s:Fireball").dmg[0].d).toBe("8d6");
  expect(act(wiz, "s:Magic Missile")).toMatchObject({ kind: "auto", repeat: 3, dmg: [{ d: "1d4", b: 1, t: "force" }] });
  expect(wiz.react.shield).toEqual({ pool: "slots", lv: 1 });   /* Scudo è una reazione, non un'azione */
  expect(wiz.missing).not.toContain("Scudo");

  /* warlock 11: Deflagrazione Occulta a 3 raggi; Rimprovero Infernale lanciato con gli slot del patto (5°) */
  const wl = await prof(page, pc("Warlock", 11, { mag: { Warlock: { cants: ["Eldritch Blast"], spl: ["Hellish Rebuke"], sec: [] } } }));
  expect(act(wl, "s:Eldritch Blast")).toMatchObject({ repeat: 3, toHit: 7, dmg: [{ d: "1d10", b: 0, t: "force" }] });
  expect(act(wl, "s:Hellish Rebuke")).toMatchObject({ cost: "reaction", uses: { pool: "pact", lv: 5 }, dmg: [{ d: "6d10", b: 0, t: "fire" }] });
  expect(wl.pools.pact).toEqual({ n: 3, lv: 5 });

  /* resistenze dai tratti razziali */
  const tf = await prof(page, pc("Fighter", 1, { race: "Tiefling", sub: "Asmodeus" }));
  expect(tf.res).toEqual(["fire"]);
});

test("riquadro nella scheda: escludere, bonus fissi, azione manuale; il profilo salvato e quello esportato li rispettano", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.evaluate(d => { C = JSON.parse(JSON.stringify(d)); sanitizeChar(); buildSheet(); saveChar(); }, ANDER);
  await expect(page.locator(".sh-cbprof")).toBeVisible();
  expect((await ls(page, "dnd5e_chars"))[0].cb.actions.some(a => a.id === "w:Dagger")).toBe(true);

  /* togli la spunta al pugnale */
  await page.locator(".sh-cbprof .cb-act", { hasText: "Pugnale" }).first().locator("input").uncheck();
  await expect(page.locator(".sh-cbprof .cb-act.off")).toHaveCount(1);
  /* bonus fissi: +1 CA (Difesa Potenziata), +2 attacchi con incantesimi */
  await page.locator(".sh-cbprof .cb-ov input").nth(0).fill("1"); await page.locator(".sh-cbprof .cb-ov input").nth(0).dispatchEvent("change");
  await page.locator(".sh-cbprof .cb-ov input").nth(2).fill("2"); await page.locator(".sh-cbprof .cb-ov input").nth(2).dispatchEvent("change");
  /* azione manuale non valida: messaggio, nulla aggiunto */
  await page.evaluate(() => { window.__uiQueue = [{ btn: "Aggiungi", fields: { name: "Colpo", dmg: "tanti danni" } }, "yes"]; });
  await page.locator(".sh-cbprof button", { hasText: "Aggiungi azione" }).click(); await page.waitForTimeout(200);
  expect(await page.evaluate(() => C.combat.add.length)).toBe(0);
  /* azione manuale valida (nome con markup: non deve finire nell'HTML) */
  await page.evaluate(t => { window.__uiQueue = [{ btn: "Aggiungi", fields: { name: t, cost: "bonus", hit: "", save: "des 15 metà", dmg: "3d6+2 fuoco", rep: "2" } }]; }, "Soffio " + TRAP);
  await page.locator(".sh-cbprof button", { hasText: "Aggiungi azione" }).click(); await page.waitForTimeout(200);
  const man = await page.evaluate(() => C.combat.add[0]);
  expect(man).toMatchObject({ cost: "bonus", kind: "save", save: "dex", dc: 15, half: true, repeat: 2, dmg: [{ d: "3d6", b: 2, t: "fire" }] });
  expect(man.id).toMatch(/^m:/);
  expect(await xss(page)).toEqual({ script: 0, markup: 0 });

  await page.evaluate(() => saveChar());
  const cb = (await ls(page, "dnd5e_chars"))[0].cb;
  expect(cb.ac).toBe(19);
  expect(cb.actions.some(a => a.id === "w:Dagger")).toBe(false);
  expect(cb.actions.find(a => a.id === "s:Ray of Frost").toHit).toBe(10);
  expect(cb.actions.find(a => a.id === "w:Light Crossbow").toHit).toBe(6);
  expect(cb.actions.find(a => a.id === man.id)).toMatchObject({ from: "manual", kind: "save", dc: 15 });

  /* eliminare l'azione manuale */
  await page.locator(".sh-cbprof .cb-act", { hasText: "Soffio" }).locator("button").click();
  expect(await page.evaluate(() => C.combat.add.length)).toBe(0);

  /* esportazione: _combat accanto a _stats */
  const [dl] = await Promise.all([page.waitForEvent("download"), page.evaluate(() => exportChar())]);
  const out = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  expect(out._combat.v).toBe(1);
  expect(out._combat.ac).toBe(19);
  expect(out.combat.off).toEqual(["w:Dagger"]);
});

test("profilo calcolato anche per i PG salvati prima (all'apertura) e dati di combattimento importati ripuliti", async ({ page }) => {
  await open(page, "characters"); await page.evaluate(() => localStorage.clear());
  const dirty = Object.assign({}, ANDER, { combat: { ac: "999", wpn: "x", off: ["w:Dagger", "<b>"], junk: 1,
    add: [{ id: "m:abc", name: "<img src=x>Colpo", cost: "boh", kind: "attack", toHit: "7", dmg: [{ d: "2d6", b: "3", t: "fire" }, { d: "<script>", t: "x" }] },
      { id: "nonmanuale", name: "X", dmg: [{ d: "1d4" }] }] } });
  await setLs(page, { dnd5e_chars: [{ id: ANDER.id, name: ANDER.name, info: "", ts: 1, data: ANDER, st: {} }] });
  await page.reload(); await page.waitForTimeout(250);
  const it = (await ls(page, "dnd5e_chars"))[0];
  expect(it.cb.v).toBe(1);
  expect(it.cb.actions.some(a => a.id === "f:cannon_ballista")).toBe(true);
  const clean = await page.evaluate(d => { C = JSON.parse(JSON.stringify(d)); sanitizeChar(); return C.combat; }, dirty);
  expect(clean).toEqual({ ac: 10, wpn: 0, spell: 0, off: ["w:Dagger", "b"],
    add: [{ id: "m:abc", name: "img src=xColpo", cost: "action", kind: "attack", repeat: 1, toHit: 7, dmg: [{ d: "2d6", b: 3, t: "fire" }, { d: "", b: 0, t: "" }] }] });
});
