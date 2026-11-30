// Classi incantatrici e opzioni: suppliche, doni del patto, Genio, liste ampliate di Tasha, talenti, incantesimi di sottoclasse.
const { test, expect, open } = require("./helpers");

/* esegue fn con un PG di prova come personaggio corrente, poi ripristina */
const withPc = (page, pc, fn) => page.evaluate(([pc, fn]) => {
  const saved = C; C = Object.assign({ race: "Human", sub: null, level: 1, method: "pb", base: { str: 8, dex: 14, con: 14, int: 10, wis: 12, cha: 16 },
    flexPick: [], asi: [], multi: [], mag: {}, copts: {}, skills: [], gear: { armor: "Leather", shield: false, weapons: [], inv: "" }, hpMode: "avg" }, pc);
  try { return new Function("return (" + fn + ")()")(); } finally { C = saved; }
}, [pc, fn.toString()]);

test("talenti: nomi ufficiali con l'inglese accanto, talenti razziali solo per la razza giusta", async ({ page }) => {
  await open(page, "characters");
  const names = await page.evaluate(() => Object.fromEntries(FEATS.map(f => [f[0], f[1]])));
  expect(names["Fey Touched"]).toBe("Contaminazione Fatata");
  expect(names["Shadow Touched"]).toBe("Contaminazione Ombrosa");
  expect(names["Crusher"]).toBe("Martello Vivente");
  expect(names["Flames of Phlegethos"]).toBe("Fiamme di Flegesto");
  expect(await page.evaluate(() => biName(FEATS.find(f => f[0] === "Fey Touched")))).toBe("Contaminazione Fatata · Fey Touched");

  const avail = race => withPc(page, race, () => featsAvail().map(f => f[0]));
  const tief = await avail({ race: "Tiefling", sub: "Asmodeus", cls: "Warlock" });
  expect(tief).toEqual(expect.arrayContaining(["Flames of Phlegethos", "Infernal Constitution", "Fey Touched"]));
  expect(tief).not.toContain("Dragon Fear");
  const human = await avail({ race: "Human", sub: "Variant Human", cls: "Fighter" });
  expect(human).toContain("Prodigy");
  expect(human).not.toContain("Flames of Phlegethos");
  expect(await avail({ race: "Gnome", sub: "Rock Gnome", cls: "Wizard" })).toEqual(expect.arrayContaining(["Fade Away", "Squat Nimbleness"]));
  expect(await avail({ race: "Elf", sub: "Wood Elf", cls: "Druid" })).toEqual(expect.arrayContaining(["Wood Elf Magic", "Elven Accuracy"]));
  expect(await avail({ race: "Elf", sub: "High Elf", cls: "Wizard" })).not.toContain("Wood Elf Magic");

  /* cambiando razza, il talento razziale non più valido viene tolto */
  const left = await withPc(page, { race: "Human", sub: "Variant Human", cls: "Fighter", feat: "Flames of Phlegethos" }, () => { sanitizeChar(); return C.feat; });
  expect(left).toBeNull();
});

test("warlock: suppliche filtrate per livello, fonte e patto; Patto del Talismano e del Tomo; tipo di genio", async ({ page }) => {
  await open(page, "characters");
  const pc = { race: "Tiefling", sub: "Asmodeus", cls: "Warlock", subclass: "The Genie", level: 7 };
  const r = await withPc(page, pc, () => {
    const g = id => classOptGroups().find(x => x.id === id);
    const inv = () => g("invoc@Warlock").pool.map(p => p[0]);
    const out = { count: g("invoc@Warlock").count, boons: g("boon@Warlock").pool.map(p => p[0]), noPact: inv(), genie: g("genie@Warlock").pool.map(p => p[0]) };
    C.copts["boon@Warlock"] = ["Pact of the Blade"]; out.blade = inv();
    C.copts["boon@Warlock"] = ["Pact of the Talisman"]; out.talisman = inv(); out.tomeGroup = !!g("tome@Warlock");
    C.copts["boon@Warlock"] = ["Pact of the Tome"]; out.tome = g("tome@Warlock") && g("tome@Warlock").count;
    out.relentless = g("invoc@Warlock").pool.find(p => p[0] === "Relentless Hex")[2];
    ENABLED.delete("XGE"); out.noXge = inv(); ENABLED.add("XGE");
    const e = entries()[0], pool = () => spellPoolFor(e, 1, 5).map(s => s[0]);
    out.genieNone = pool();
    C.copts["genie@Warlock"] = ["Efreeti"]; out.efreeti = pool();
    C.copts["genie@Warlock"] = ["Djinni"]; out.djinni = pool();
    out.chip = optGroupRow(g("invoc@Warlock"));
    return out;
  });
  expect(r.count).toBe(4);
  expect(r.boons).toEqual(["Pact of the Chain", "Pact of the Blade", "Pact of the Tome", "Pact of the Talisman"]);
  expect(r.genie).toEqual(["Dao", "Djinni", "Efreeti", "Marid"]);
  expect(r.noPact).toEqual(expect.arrayContaining(["Relentless Hex", "Tomb of Levistus", "Trickster's Escape", "Eldritch Mind", "Undying Servitude", "Bewitching Whispers"]));
  expect(r.noPact).not.toEqual(expect.arrayContaining(["Thirsting Blade"]));
  expect(r.noPact).not.toContain("Minions of Chaos");   // 9° livello
  expect(r.blade).toEqual(expect.arrayContaining(["Thirsting Blade", "Improved Pact Weapon", "Eldritch Smite"]));
  expect(r.blade).not.toContain("Rebuke of the Talisman");
  expect(r.talisman).toEqual(expect.arrayContaining(["Rebuke of the Talisman", "Protection of the Talisman"]));
  expect(r.talisman).not.toContain("Bond of the Talisman");   // 12° livello
  expect(r.tomeGroup).toBe(false);
  expect(r.tome).toBe(3);
  expect(r.relentless).toMatch(/Richiede Sortilegio/);
  expect(r.noXge).not.toContain("Relentless Hex");
  expect(r.genieNone).toEqual(expect.arrayContaining(["Detect Evil and Good", "Phantasmal Force"]));
  expect(r.genieNone).not.toContain("Fireball");
  expect(r.efreeti).toEqual(expect.arrayContaining(["Burning Hands", "Scorching Ray", "Fireball"]));
  expect(r.efreeti).not.toContain("Thunderwave");
  expect(r.djinni).toContain("Thunderwave");
  expect(r.djinni).not.toContain("Fireball");
  expect(r.chip).toContain('Sortilegio Implacabile <small class="chip-en">Relentless Hex</small>');
});

test("liste ampliate di Tasha: con Tasha tra le fonti, solo per la classe vera (non per il Cavaliere Mistico)", async ({ page }) => {
  await open(page, "characters");
  const pool = (cls, lv, o = {}) => withPc(page, Object.assign({ cls, level: lv }, o), () => spellPoolFor(entries()[0], 0, 9).map(s => s[0]));
  expect(await pool("Warlock", 17)).toEqual(expect.arrayContaining(["Mislead", "Planar Binding", "Teleportation Circle"]));
  expect(await pool("Cleric", 17)).toEqual(expect.arrayContaining(["Aura of Vitality", "Sunbeam", "Power Word Heal"]));
  expect(await pool("Ranger", 17)).toEqual(expect.arrayContaining(["Entangle", "Revivify", "Greater Restoration"]));
  expect(await pool("Wizard", 17)).toEqual(expect.arrayContaining(["Augury", "Speak with Dead"]));
  expect(await pool("Fighter", 13, { subclass: "Eldritch Knight" })).not.toContain("Augury");
  const noTce = await page.evaluate(() => { ENABLED.delete("TCE"); try { const saved = C;
    C = { race: "Human", cls: "Warlock", level: 17, multi: [], mag: {}, copts: {} }; try { return spellPoolFor(entries()[0], 0, 9).map(s => s[0]); } finally { C = saved; } }
    finally { ENABLED.add("TCE"); } });
  expect(noTce).not.toContain("Mislead");
});

test("incantesimi nuovi, incantesimi sempre preparati delle sottoclassi e caratteristica delle armi", async ({ page }) => {
  await open(page, "characters");
  const db = await page.evaluate(() => ({ holes: SPELLS.filter(s => !Array.isArray(s)).length, names: SPELLS.map(s => s[0]),
    det: ["Infernal Calling", "Gravity Sinkhole", "Silvery Barbs", "Wither and Bloom"].every(n => SPELL_DET[n]) }));
  expect(db.holes).toBe(0);
  expect(db.names).toEqual(expect.arrayContaining(["Infernal Calling", "Nathair's Mischief", "Borrowed Knowledge", "Gravity Sinkhole", "Time Ravage", "Sapping Sting"]));
  expect(new Set(db.names).size).toBe(db.names.length);
  expect(db.det).toBe(true);

  const art = await withPc(page, { cls: "Artificer", subclass: "Artillerist", level: 12, base: { str: 8, dex: 14, con: 14, int: 18, wis: 12, cha: 8 } },
    () => ({ gr: grantedSpells(entries()[0]).spells, cb: combatProfile(C) }));
  expect(art.gr).toEqual(["Shield", "Thunderwave", "Scorching Ray", "Shatter", "Fireball", "Wind Wall"]);
  const fb = art.cb.actions.find(a => a.id === "s:Fireball");
  expect(fb.dmg.map(d => d.d)).toEqual(["8d6", "1d8"]);   // Arma da Fuoco Arcana
  expect(art.cb.missing).toContain("Muro di Vento");
  expect(art.cb.missing).not.toContain("Scudo");   // Scudo è una reazione simulata
  expect(art.cb.react.shield).toEqual({ pool: "slots", lv: 1 });
  const spores = await withPc(page, { cls: "Druid", subclass: "Circle of Spores", level: 5 }, () => grantedSpells(entries()[0]).spells);
  expect(spores).toEqual(["Blindness/Deafness", "Gentle Repose", "Animate Dead", "Gaseous Form"]);

  /* Lama del Sortilegio: Car per le armi (non a due mani); Monaco: Des con il bastone */
  const hex = await withPc(page, { cls: "Warlock", subclass: "The Hexblade", level: 1, gear: { armor: "Leather", shield: false, weapons: ["Longsword", "Greatsword"], inv: "" } },
    () => combatProfile(C).actions.filter(a => a.from === "weapon").map(a => [a.id, a.toHit]));
  expect(hex).toEqual([["w:Longsword", 5], ["w:Greatsword", 1]]);
  const monk = await withPc(page, { cls: "Monk", level: 1, gear: { armor: "None", shield: false, weapons: ["Quarterstaff"], inv: "" } },
    () => combatProfile(C).actions.find(a => a.id === "w:Quarterstaff").toHit);
  expect(monk).toBe(4);
});

test("talenti con scelte: Adepto Occulto (solo suppliche senza prerequisiti), Adepto di Metamagia, Rudimenti", async ({ page }) => {
  await open(page, "characters");
  const r = await withPc(page, { race: "Human", sub: "Variant Human", cls: "Fighter", level: 4, feat: "Eldritch Adept",
    asi: [{ type: "feat", feat: "Metamagic Adept" }] }, () => {
    const g = id => classOptGroups().find(x => x.id === id);
    return { ea: g("ft@eadept").pool.map(p => p[0]), meta: g("ft@meta").count };
  });
  expect(r.ea).toEqual(expect.arrayContaining(["Armor of Shadows", "Devil's Sight", "Eldritch Mind"]));
  for (const n of ["Agonizing Blast", "Thirsting Blade", "Relentless Hex", "Minions of Chaos"]) expect(r.ea).not.toContain(n);
  expect(r.meta).toBe(2);
});
