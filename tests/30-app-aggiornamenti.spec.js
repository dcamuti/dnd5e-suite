// App per Windows, aggiornamenti: si simulano i comandi di src-tauri/src/agg.rs e si controlla la logica delle pagine
// (common/app-agg.js): controllo automatico una volta al giorno, proposta, installazione, controllo a mano dal menu Dati.
const { test, expect } = require("./helpers");

const FAKE = () => {
  window.__calls = [];
  window.__TAURI_INTERNALS__ = { invoke: async (cmd) => {
    window.__calls.push(cmd);
    const nuova = localStorage.getItem("__nuova");
    switch (cmd) {
      case "dati_info": return { cartella: null, prima: false };
      case "agg_versione": return "1.2.0";
      case "agg_controlla": if (localStorage.getItem("__offline")) throw new Error("rete assente");
        return nuova ? { version: nuova, attuale: "1.2.0", notes: "Novità: <b>grimorio</b>", date: "" } : null;
      case "agg_installa": return null;
    }
    throw new Error("comando sconosciuto " + cmd);
  } };
};
test.beforeEach(async ({ context }) => { await context.addInitScript(FAKE); });
const calls = page => page.evaluate(() => window.__calls);

test("all'avvio: nuova versione proposta, «Aggiorna ora» installa; il giorno stesso non si richiede", async ({ page }) => {
  await page.goto("/index.html");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("__nuova", "1.3.0"); }); await page.reload();
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => (window.__uiLog || []).join("|"))).toContain("Aggiornamento disponibile → Aggiorna ora");
  expect(await calls(page)).toEqual(expect.arrayContaining(["agg_controlla", "agg_installa"]));
  await page.reload(); await page.waitForTimeout(5000);
  expect(await calls(page)).not.toContain("agg_controlla");
  /* menu Dati: versione e controllo a mano */
  await expect(page.locator("#snAppUpd")).toContainText("Controlla aggiornamenti (versione 1.2.0)");
});

test("a mano dal menu: già aggiornata lo dice; senza rete lo dice; il controllo automatico senza rete tace", async ({ page }) => {
  await page.goto("/npcs/index.html");
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem("__offline", "1"); }); await page.reload();
  await page.waitForTimeout(5000);
  expect(await page.evaluate(() => (window.__uiLog || []).length)).toBe(0);
  await page.evaluate(() => appUpdCheck(true)); await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.__uiLog || []).join("|"))).toContain("Controllo degli aggiornamenti non riuscito");
  await page.evaluate(() => { localStorage.removeItem("__offline"); window.__uiLog = []; });
  await page.evaluate(() => appUpdCheck(true)); await page.waitForTimeout(500);
  expect(await page.evaluate(() => (window.__uiLog || []).join("|"))).toContain("Nessun aggiornamento");
});

test("le finestre aperte dall'app (vista giocatori) non controllano gli aggiornamenti", async ({ page, context }) => {
  await page.goto("/index.html"); await page.evaluate(() => { localStorage.clear(); localStorage.setItem("__nuova", "1.3.0"); });
  const [pop] = await Promise.all([context.waitForEvent("page"), page.evaluate(() => window.open("/maps/index.html", "_blank"))]);
  await pop.waitForTimeout(5000);
  expect(await pop.evaluate(() => window.__calls)).not.toContain("agg_controlla");
});
