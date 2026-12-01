// App per Windows, dati su file: si simula il lato Rust (src-tauri/src/dati.rs) con una cartella finta nel localStorage
// e si controlla la logica delle pagine (common/app-dati.js): scelta della cartella, salvataggio, ricarica, modifiche da un altro PC.
const { test, expect } = require("./helpers");

/* cartella finta: __fs = {dir, files:{rel:{text|b64, mtime}}}; __noti (date lette/scritte da «questa app») in sessionStorage */
const FAKE = () => {
  const fs = () => JSON.parse(localStorage.getItem("__fs") || '{"dir":null,"files":{}}'), save = f => localStorage.setItem("__fs", JSON.stringify(f));
  const noti = () => JSON.parse(sessionStorage.getItem("__noti") || "{}"), setNoti = n => sessionStorage.setItem("__noti", JSON.stringify(n));
  let clock = Date.now();
  /* «riavvio dell'app» chiesto dal test: la sessione di Rust (date note, primo avvio) riparte da zero */
  if (localStorage.getItem("__restart")) { sessionStorage.clear(); localStorage.removeItem("__restart"); }
  /* finestre della suite: le risposte e il registro passano anche attraverso i ricaricamenti della pagina */
  try { if (localStorage.getItem("__q")) { window.__uiQueue = JSON.parse(localStorage.getItem("__q")); localStorage.removeItem("__q"); } } catch (e) {}
  window.addEventListener("pagehide", () => { try { localStorage.setItem("__log", (localStorage.getItem("__log") || "") + "|" + (window.__uiLog || []).join("|")); } catch (e) {} });
  const tick = () => (clock = Math.max(clock + 1, Date.now()));
  window.__TAURI_INTERNALS__ = { invoke: async (cmd, a) => {
    const f = fs(), n = noti();
    (window.__calls = window.__calls || []).push(cmd + (a && a.rel ? ":" + a.rel : ""));
    switch (cmd) {
      case "dati_info": { const prima = !sessionStorage.getItem("__avviata"); sessionStorage.setItem("__avviata", "1"); return { cartella: f.dir, prima }; }
      case "dati_scegli": f.dir = "C:\\Dati"; save(f); setNoti({}); return f.dir;
      case "dati_apri": return null;
      case "dati_leggi": { const x = f.files[a.rel]; if (!x || x.text == null) return null; n[a.rel] = x.mtime; setNoti(n); return { text: x.text, mtime: x.mtime }; }
      case "dati_scrivi": { const x = f.files[a.rel];
        if (x && !a.force && n[a.rel] != null && n[a.rel] !== x.mtime) return { ok: false, conflict: true, mtime: x.mtime };
        if (x && x.text === a.text) { n[a.rel] = x.mtime; setNoti(n); return { ok: true, conflict: false, mtime: x.mtime }; }
        f.files[a.rel] = { text: a.text, mtime: tick() }; save(f); n[a.rel] = f.files[a.rel].mtime; setNoti(n); return { ok: true, conflict: false, mtime: f.files[a.rel].mtime }; }
      case "dati_leggi_bin": { const x = f.files[a.rel]; return x && x.b64 || null; }
      case "dati_scrivi_bin": if (!f.files[a.rel]) { f.files[a.rel] = { b64: a.b64, mtime: tick() }; save(f); } return null;
      case "dati_elenco": return Object.keys(f.files).filter(r => r.indexOf(a.rel + "/") === 0 && !r.slice(a.rel.length + 1).includes("/")).map(r => ({ name: r.slice(a.rel.length + 1), mtime: f.files[r].mtime }));
      case "dati_elimina": delete f.files[a.rel]; save(f); return null;
    }
    throw new Error("comando sconosciuto " + cmd);
  } };
};
const log = page => page.evaluate(() => (localStorage.getItem("__log") || "") + "|" + (window.__uiLog || []).join("|"));
const files = page => page.evaluate(() => JSON.parse(localStorage.getItem("__fs") || '{"files":{}}').files);
const camp = (fl) => { const k = Object.keys(fl).find(r => r.startsWith("campagne/")); return k ? JSON.parse(fl[k].text) : null; };
/* «riavvio dell'app»: nuova sessione (Rust riparte), stessa cartella */
const restart = async (page, url) => { await page.evaluate(() => localStorage.setItem("__restart", "1")); await page.goto(url || "/index.html"); await page.waitForTimeout(800); };

test.beforeEach(async ({ context }) => { await context.addInitScript(FAKE); });

test("primo avvio: si propone la cartella, la si sceglie e i dati ci finiscono; le modifiche seguono", async ({ page }) => {
  await page.goto("/index.html"); await page.waitForTimeout(400);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.reload(); await page.waitForTimeout(1200);
  expect(await page.evaluate(() => (window.__uiLog || []).join())).toContain("Dove salvare i dati?");
  let fl = await files(page);
  expect(Object.keys(fl)).toContain("antro.json");
  expect(Object.keys(fl).filter(r => r.startsWith("campagne/")).length).toBe(1);
  expect(JSON.parse(fl["antro.json"].text).type).toBe("antro_dati");
  /* menu Dati: cartella indicata */
  expect(await page.locator("#snAppDir").textContent()).toContain("C:\\Dati");
  /* una modifica arriva nel file della campagna */
  await page.goto("/npcs/index.html"); await page.waitForTimeout(500);
  await page.evaluate(() => dbSet("npcs", [{ id: "npc_1", nome: "Brunilde" }])); await page.waitForTimeout(1800);
  fl = await files(page);
  expect(camp(fl).store.dnd5e_npcs).toContain("Brunilde");
  /* la domanda iniziale non si ripete */
  await restart(page);
  expect(await page.evaluate(() => (window.__uiLog || []).join())).not.toContain("Dove salvare");
});

test("app vuota con la cartella piena (reinstallazione): si propone di caricare i dati, immagini comprese", async ({ page }) => {
  await page.goto("/maps/index.html"); await page.waitForTimeout(400);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("__fs", JSON.stringify({ dir: "C:\\Dati", files: {} })); });
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(async () => { dbSet("npcs", [{ id: "npc_1", nome: "Ottone" }]);
    const c = document.createElement("canvas"); c.width = 8; c.height = 8; const blob = await new Promise(r => c.toBlob(r, "image/png"));
    await assetPut({ id: "tok_abc", name: "Ritratto", kind: "token", mime: "image/png", w: 8, h: 8, hash: "", size: blob.size, blob }); });
  await page.waitForTimeout(2200);
  let fl = await files(page);
  expect(Object.keys(fl)).toContain("immagini/tok_abc.png");
  expect(JSON.parse(fl["immagini/indice.json"].text)[0]).toMatchObject({ id: "tok_abc", name: "Ritratto" });
  /* app «reinstallata»: dati interni spariti, cartella intatta; si riparte dalla home, come all'avvio dell'app */
  /* (l'app «chiusa» non salva più: si ferma la sincronizzazione prima di svuotare i dati interni) */
  await page.evaluate(async () => { APP_STOP = true; clearTimeout(APP_T); APP_T = null;
    const fsv = localStorage.getItem("__fs"); localStorage.clear(); localStorage.setItem("__fs", fsv); await assetDel("tok_abc"); });
  await restart(page); await page.waitForTimeout(1700);
  expect(await log(page)).toContain("Dati trovati");
  await page.waitForTimeout(800);
  expect(JSON.stringify(await page.evaluate(() => dbGet("npcs", [])))).toContain("Ottone");
  expect(await page.evaluate(async () => (await assetAll()).map(a => a.name))).toEqual(["Ritratto"]);
});

test("modifica da un altro PC mentre l'app è aperta: la scrittura si ferma e si sceglie cosa tenere", async ({ page }) => {
  await page.goto("/npcs/index.html"); await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("__fs", JSON.stringify({ dir: "C:\\Dati", files: {} })); });
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => dbSet("npcs", [{ id: "npc_1", nome: "Qui" }])); await page.waitForTimeout(1800);
  /* l'altro PC riscrive il file della campagna */
  await page.evaluate(() => { const f = JSON.parse(localStorage.getItem("__fs")), k = Object.keys(f.files).find(r => r.startsWith("campagne/"));
    const o = JSON.parse(f.files[k].text); o.store.dnd5e_npcs = JSON.stringify([{ id: "npc_2", nome: "Altrove" }]); f.files[k] = { text: JSON.stringify(o), mtime: Date.now() + 5000 };
    localStorage.setItem("__fs", JSON.stringify(f)); window.__uiQueue = ["Carica quelli della cartella"]; });
  await page.evaluate(() => dbSet("npcs", [{ id: "npc_1", nome: "Qui" }, { id: "npc_3", nome: "Nuovo" }])); await page.waitForTimeout(2500);
  expect(await log(page)).toContain("Dati cambiati da un altro PC");
  const npcs = JSON.stringify(await page.evaluate(() => dbGet("npcs", [])));
  expect(npcs).toContain("Altrove"); expect(npcs).not.toContain("Nuovo");
});

test("avvio con la cartella più recente dell'app (altro PC): si chiede quali tenere; «tieni questi» sovrascrive", async ({ page }) => {
  await page.goto("/npcs/index.html"); await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem("__fs", JSON.stringify({ dir: "C:\\Dati", files: {} })); });
  await page.reload(); await page.waitForTimeout(800);
  await page.evaluate(() => dbSet("npcs", [{ id: "npc_1", nome: "Locale" }])); await page.waitForTimeout(1800);
  await page.evaluate(() => { const f = JSON.parse(localStorage.getItem("__fs")), k = Object.keys(f.files).find(r => r.startsWith("campagne/"));
    const o = JSON.parse(f.files[k].text); o.store.dnd5e_npcs = JSON.stringify([{ id: "npc_9", nome: "Remoto" }]); f.files[k] = { text: JSON.stringify(o), mtime: Date.now() + 60000 };
    localStorage.setItem("__fs", JSON.stringify(f)); });
  await page.evaluate(() => localStorage.setItem("__q", JSON.stringify(["Tieni quelli di questa app"]))); await restart(page, "/npcs/index.html"); await page.waitForTimeout(700);
  expect(await log(page)).toContain("Quali dati tenere?");
  expect(camp(await files(page)).store.dnd5e_npcs).toContain("Locale");
});

test("nel browser (non nell'app) non succede nulla di tutto questo", async ({ page, context }) => {
  await page.goto("/npcs/index.html"); await page.evaluate(() => { delete window.__TAURI_INTERNALS__; });
  await page.addInitScript(() => { delete window.__TAURI_INTERNALS__; });
  await page.reload(); await page.waitForTimeout(500);
  expect(await page.evaluate(() => [IN_APP, document.getElementById("snAppDir")])).toEqual([false, null]);
  await page.evaluate(() => dbSet("npcs", [])); await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window.__calls || []).length)).toBe(0);
});
