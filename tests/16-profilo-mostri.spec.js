// Profilo di combattimento dei mostri (Incontri): il testo delle azioni del bestiario diventa lo stesso formato dei PG.
const { test, expect, open } = require("./helpers");

test("bestiario: tutti i mostri hanno un profilo, ≥95% delle azioni con danni riconosciute, multiattacchi ricostruiti", async ({ page }) => {
  await open(page, "encounters");
  const r = await page.evaluate(() => {
    const out = { mostri: 0, errori: [], danni: 0, ok: 0, multi: 0, multiOk: 0, approx: 0, nonRiconosciute: [] };
    const clean = n => n.replace(/\s*\((?:Ricarica|Costa|\d+\/giorno)[^)]*\)/gi, "").trim();
    MONSTERS.forEach(m => {
      out.mostri++; const cb = monsterProfile(m);
      if (cb.error || !(cb.ac > 0) || !(cb.hpM > 0)) { out.errori.push(m.n); return; }
      (m.act || []).forEach(([n, t]) => {
        if (/^Multiattacco/i.test(n)) { out.multi++; const a = cb.actions.find(x => x.kind === "multi");
          if (a && a.seq.every(s => cb.actions.some(x => x.id === s.ref && x.kind === "attack"))) { out.multiOk++; if (a.approx) out.approx++; } return; }
        if (!/al colpire|dann[oi]/.test(t)) return;
        out.danni++;
        if (cb.actions.some(a => a.name === clean(n))) out.ok++; else out.nonRiconosciute.push(m.n + " / " + n);
      });
    });
    return out;
  });
  expect(r.mostri).toBeGreaterThan(300);
  expect(r.errori).toEqual([]);
  expect(r.ok / r.danni, "azioni non riconosciute:\n" + r.nonRiconosciute.join("\n")).toBeGreaterThanOrEqual(0.95);
  expect(r.multiOk).toBe(r.multi);
  expect(r.approx).toBeLessThanOrEqual(3);
});

test("casi campione: attacchi, multiattacco, soffio con ricarica, azioni leggendarie, TS, resistenze", async ({ page }) => {
  await open(page, "encounters");
  const get = n => page.evaluate(n => monsterProfile(MONSTERS.find(m => m.n === n)), n);
  const name = (cb, id) => cb.actions.find(a => a.id === id).name;

  const gob = await get("Goblin");
  expect([gob.ac, gob.hpM, gob.hpDice, gob.init, gob.spd]).toEqual([15, 7, "2d6", 2, 30]);
  expect(gob.actions.map(a => [a.name, a.kind, a.toHit, a.range])).toEqual([["Scimitarra", "attack", 4, "melee"], ["Arco corto", "attack", 4, "ranged"]]);
  expect(gob.actions[0].dmg).toEqual([{ d: "1d6", b: 2, t: "slashing" }]);

  const cap = await get("Bandit Captain");
  const mc = cap.actions.find(a => a.kind === "multi");
  expect(mc.seq.map(s => s.n + "×" + name(cap, s.ref))).toEqual(["2×Scimitarra", "1×Pugnale"]);
  expect(cap.react).toEqual({ parry: 2 });   // la Parata ora è una reazione simulata

  const dr = await get("Adult Red Dragon");
  expect(dr.saves).toMatchObject({ dex: 6, con: 13, wis: 7, cha: 11, str: 8 });
  expect(dr.imm).toEqual(["fire"]);
  expect(dr.actions.find(a => a.kind === "multi").seq.map(s => s.n + "×" + name(dr, s.ref))).toEqual(["1×Morso", "2×Artiglio"]);
  expect(dr.actions.find(a => a.name === "Morso").dmg).toEqual([{ d: "2d10", b: 8, t: "piercing" }, { d: "2d6", b: 0, t: "fire" }]);
  expect(dr.actions.find(a => a.name === "Soffio di Fuoco")).toMatchObject({ kind: "save", save: "dex", dc: 21, half: true, recharge: 5, targets: 4,
    dmg: [{ d: "18d6", b: 0, t: "fire" }] });
  expect(dr.pools.legendary).toBe(3);
  expect(dr.actions.find(a => a.name === "Colpo di Coda")).toMatchObject({ cost: "legendary", kind: "ref", legCost: 1 });
  expect(name(dr, dr.actions.find(a => a.name === "Colpo di Coda").ref)).toBe("Coda");
  expect(dr.actions.find(a => a.name === "Attacco d'Ala")).toMatchObject({ cost: "legendary", kind: "save", legCost: 2, dc: 22 });
  expect(dr.missing).toContain("Individuare (leggendaria)");
  /* azioni che infliggono solo una condizione */
  expect(dr.actions.find(a => a.name === "Presenza Terrificante")).toMatchObject({ kind: "save", save: "wis", dc: 19, dmg: [],
    conds: [{ c: "frightened", save: { ab: "wis", dc: 19 }, dur: "min" }] });

  const lich = await get("Lich");
  expect(lich.res).toEqual(["cold", "lightning", "necrotic"]);
  expect(lich.imm).toEqual(["poison", "bludgeoning:nm", "piercing:nm", "slashing:nm"]);
  expect(lich.missing.some(m => m.startsWith("Incantesimi non simulati"))).toBe(true);

  /* "Tre attacchi in mischia: uno coi serpenti e due con la spada corta. Oppure due attacchi a distanza." */
  const med = await get("Medusa");
  expect(med.actions.find(a => a.kind === "multi").seq.reduce((t, s) => t + s.n, 0)).toBe(3);
});

test("homebrew o dati strani: nessun errore, testo non riconosciuto tra i non simulati", async ({ page }) => {
  await open(page, "encounters");
  const r = await page.evaluate(() => [
    monsterProfile({ n: "Vuoto" }),
    monsterProfile({ it: "Strano", ac: "dodici", hp: "", ab: [1, 2], sv: "boh", res: "tutto", act: [["Colpo", "Fa male."], ["Multiattacco", "Tanti attacchi."], null], leg: "x" }),
    monsterProfile({ it: "Bruto", ac: "14", hp: "30 (4d8+12)", spd: "9 m", ab: [18, 10, 16, 6, 10, 6],
      act: [["Multiattacco", "Due attacchi con l'ascia."], ["Ascia", "Attacco con arma da mischia: +6 al colpire, portata 1,5 m. Colpito: 9 (1d10+4) danni taglienti."]] }),
  ]);
  expect(r[0].error).toBeUndefined();
  expect(r[0].actions).toEqual([]);
  expect(r[1].error).toBeUndefined();
  expect([r[1].ac, r[1].hpM, r[1].res, r[1].actions]).toEqual([0, 0, [], []]);
  expect(r[1].missing).toEqual(["Colpo", "Multiattacco"]);
  expect(r[2].actions.find(a => a.kind === "multi").seq).toEqual([{ ref: "a1", n: 2 }]);
  expect(r[2].saves.str).toBe(4);
});
