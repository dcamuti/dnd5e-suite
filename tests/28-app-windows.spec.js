// App per Windows (Antro del Master): la cartella dell'app contiene il sito e nient'altro; dentro l'app niente service worker
// e la home porta il nome dell'app. L'app vera si costruisce su GitHub (lavoro «App Windows»).
const { execFileSync } = require("child_process");
const fs = require("fs"), path = require("path");
const { test, expect, open } = require("./helpers");
const root = path.join(__dirname, "..");

test("cartella dell'app: home, 7 tool, font e icone; niente test, strumenti né service worker", async () => {
  execFileSync(process.execPath, [path.join(root, "tools", "build-app.js")], { cwd: root });
  const dist = path.join(root, "app-dist"), has = p => fs.existsSync(path.join(dist, p));
  for (const p of ["index.html", "manifest.webmanifest", "fonts/cinzel-latin-700-normal.woff2", "icons/icon-512.png",
    ...["characters", "npcs", "encounters", "world", "journal", "puzzles", "maps"].map(t => t + "/index.html")]) expect(has(p), p).toBe(true);
  for (const p of ["sw.js", "tests", "tools", "node_modules", "src-tauri", "package.json", "common"]) expect(has(p), p).toBe(false);
  const conf = JSON.parse(fs.readFileSync(path.join(root, "src-tauri", "tauri.conf.json"), "utf8"));
  expect(conf.productName).toBe("Antro del Master");
  expect(conf.build.frontendDist).toBe("../app-dist");
  expect(conf.bundle.windows.nsis.installMode).toBe("currentUser");
});

test("dentro l'app: la home parla dell'app e il service worker non viene registrato", async ({ page, context }) => {
  await context.addInitScript(() => { window.__TAURI_INTERNALS__ = {}; });
  await page.goto("/index.html"); await page.waitForTimeout(300);
  await expect(page.locator(".gb-name")).toHaveText("Antro del Master");
  await expect(page.locator("#homeFoot")).toContainText("questa app");
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  await page.goto("/characters/index.html"); await page.waitForTimeout(300);
  expect(await page.evaluate(() => IN_APP)).toBe(true);
});

test("home: il titolo è la campagna in corso; «Riprendi» compare solo con qualcosa da riprendere", async ({ page }) => {
  await page.goto("/index.html"); await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForTimeout(300);
  await expect(page.locator(".gb-name")).toHaveText("Antro del Master");
  await expect(page.locator("#homeTitle")).toHaveText("La mia campagna");
  await expect(page.locator("#hmResume")).toBeHidden();
  await page.evaluate(() => {
    localStorage.setItem("dnd5e_maps", JSON.stringify([{ id: "map_a", name: "Cripta", grid: { w: 5, h: 5 }, updated: "2026-11-30T21:40:00.000Z" }, { id: "map_b", name: "Vecchia", grid: { w: 5, h: 5 }, updated: "2026-01-01T00:00:00.000Z" }]));
    localStorage.setItem("dnd5e_enc_trk", JSON.stringify({ round: 2, turn: 1, list: [{ id: "a", name: "Aria" }, { id: "b", name: "Gnoll <b>x</b>" }] }));
    localStorage.setItem("dnd5e_diary", JSON.stringify({ sessions: [{ id: "s", date: "2026-11-24", title: "Sessione 12" }], hooks: [{ text: "a" }, { text: "b", done: true }] }));
  });
  await page.reload(); await page.waitForTimeout(300);
  const cards = page.locator("#hmRes a");
  await expect(cards).toHaveCount(3);
  await expect(cards.nth(0)).toContainText("Tocca a Gnoll <b>x</b>");
  await expect(cards.nth(0)).toHaveAttribute("href", "encounters/index.html#tracker");
  await expect(cards.nth(1)).toContainText("Cripta"); await expect(cards.nth(1)).toHaveAttribute("href", "maps/index.html#open=map_a");
  await expect(cards.nth(2)).toContainText("Un aggancio aperto");
});

test("stampa della scheda: il titolo della pagina diventa il nome del PG e poi torna com'era", async ({ page }) => {
  await open(page, "characters");
  await page.evaluate(() => { C = Object.assign(newChar(), { name: "Elora", race: "Elf", cls: "Wizard", level: 1 }); buildSheet(); });
  const before = await page.title();
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  expect(await page.title()).toBe("Elora — Scheda del personaggio");
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  expect(await page.title()).toBe(before);
});

test("app: un solo avvio alla volta e avviso dei file salvati (configurazione)", async () => {
  const main = fs.readFileSync(path.join(root, "src-tauri", "src", "main.rs"), "utf8"), cargo = fs.readFileSync(path.join(root, "src-tauri", "Cargo.toml"), "utf8");
  expect(cargo).toContain("tauri-plugin-single-instance");
  expect(main).toContain("tauri_plugin_single_instance::init");
  expect(main).toContain("DownloadEvent::Finished");
  expect(main).toContain("uiNote");
});
