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

test("dentro l'app: la home si chiama Antro del Master e il service worker non viene registrato", async ({ page, context }) => {
  await context.addInitScript(() => { window.__TAURI_INTERNALS__ = {}; });
  await page.goto("/index.html"); await page.waitForTimeout(300);
  await expect(page.locator("#homeTitle")).toHaveText("Antro del Master");
  await expect(page.locator("#homeFoot")).toContainText("questa app");
  expect(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)).toBe(0);
  await page.goto("/characters/index.html"); await page.waitForTimeout(300);
  expect(await page.evaluate(() => IN_APP)).toBe(true);
});

test("nel browser: la home resta Suite D&D 5E", async ({ page }) => {
  await page.goto("/index.html"); await page.waitForTimeout(300);
  await expect(page.locator("#homeTitle")).toHaveText("Suite D&D 5E");
});
