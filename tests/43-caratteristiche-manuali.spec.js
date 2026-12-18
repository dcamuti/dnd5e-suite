// Schede PG: le caratteristiche si possono scrivere a mano, oltre a Standard Array, Point Buy e 4d6.
const { test, expect, open } = require("./helpers");

test("caratteristiche: inserimento manuale con bonus razziali e controllo dei valori", async ({ page }) => {
  await open(page, "characters");
  const r = await page.evaluate(() => {
    localStorage.clear();
    C = newChar(); C.race = "Half-Orc"; C.cls = "Barbarian"; C.level = 1; step = 2; renderStep();
    const out = {};
    out.chip = [...document.querySelectorAll("#wizardBody .chip")].some(c => c.textContent.includes("Inserimento manuale"));
    setMethod("manual");
    out.inputs = document.querySelectorAll("#wizardBody .abil-man").length;
    out.start = ABILS.map(a => C.base[a]);
    const set = (i, v) => { const el = document.querySelectorAll("#wizardBody .abil-man")[i]; el.value = v; el.dispatchEvent(new Event("change")); };
    set(0, 17); out.str = C.base.str; out.finStr = finalScores().str;
    set(1, 25); out.tooHigh = abilValid();
    set(1, ""); out.empty = abilValid();
    set(1, 14); out.ok = abilValid();
    return out;
  });
  expect(r.chip).toBe(true);
  expect(r.inputs).toBe(6);
  expect(r.start).toEqual([10, 10, 10, 10, 10, 10]);
  expect(r.str).toBe(17);
  expect(r.finStr).toBe(19);                 // +2 del mezzorco
  expect(r.tooHigh).toContain("da 1 a 20");
  expect(r.empty).toContain("da 1 a 20");
  expect(r.ok).toBeNull();
});
