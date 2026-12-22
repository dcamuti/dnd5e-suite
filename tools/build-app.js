// Prepara la cartella app-dist/ con i file del sito per l'app Windows (Tauri): la home, i 7 tool, la pagina del tavolo, font, icone e manifest.
// Restano fuori test, strumenti di sviluppo, node_modules e il service worker (nell'app i file sono già tutti in locale).
// Lo lancia da solo «npx tauri build» (beforeBuildCommand in src-tauri/tauri.conf.json).
"use strict";
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), out = path.join(root, "app-dist");
const TOOLS = ["characters", "npcs", "encounters", "world", "journal", "puzzles", "maps"];
/* prova-accesso/: verifica dell'accesso all'account (M0), si apre solo con «--prova-accesso» */
/* tavolo/: la pagina che i giocatori aprono sul telefono (servita dall'app, src-tauri/src/tavolo.rs) */
const ITEMS = ["index.html", "manifest.webmanifest", "fonts", "icons", "tavolo", "prova-accesso", ...TOOLS];

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const it of ITEMS) {
  const src = path.join(root, it);
  if (!fs.existsSync(src)) throw new Error("manca " + it);
  fs.cpSync(src, path.join(out, it), { recursive: true });
}
const n = fs.readdirSync(out, { recursive: true }).length;
console.log(`app-dist pronta: ${n} file e cartelle`);
