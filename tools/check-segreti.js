// Cerca chiavi segrete nei file del repository, che è pubblico. Nelle pagine può stare solo la chiave pubblica di Supabase (sb_publishable_…).
// Uso (dalla radice del repository):  node tools/check-segreti.js   → esce con errore se ne trova una. Il valore trovato non viene mai stampato.
"use strict";
const fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");
const root = path.join(__dirname, "..");

/* le vecchie chiavi di Supabase sono JWT: quella pubblica ha ruolo «anon», quella segreta «service_role» */
const jwtSegreto = t => { try { const d = JSON.parse(Buffer.from(t.split(".")[1], "base64").toString("utf8")); return d.role !== "anon"; } catch (e) { return false; } };
const REGOLE = [
  ["chiave segreta di Supabase", /\bsb_secret_[A-Za-z0-9_-]{10,}/g],
  ["token personale di Supabase", /\bsbp_[A-Za-z0-9]{20,}/g],
  ["token JWT (service_role o di un utente)", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, jwtSegreto],
  ["indirizzo di un database con password", /\bpostgres(?:ql)?:\/\/[^\s:/@"'`]+:[^\s@"'`]+@[^\s"'`]+/g, t => !/@(localhost|127\.0\.0\.1)\b/.test(t)],
  ["segreto OAuth di Google", /\bGOCSPX-[A-Za-z0-9_-]{10,}/g],
  ["token di GitHub", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/g],
  ["chiave privata", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/g],
];
function cerca(testo) {
  const out = [];
  for (const [nome, re, conferma] of REGOLE) for (const m of testo.matchAll(re)) if (!conferma || conferma(m[0])) out.push({ nome, riga: testo.slice(0, m.index).split("\n").length });
  return out;
}
module.exports = { cerca };

if (require.main === module) {
  /* i file già nel repository e quelli nuovi non ignorati: così avvisa anche prima del commit */
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, maxBuffer: 1 << 26 }).toString("utf8").split("\0").filter(Boolean);
  let bad = 0;
  for (const f of new Set(files)) {
    const p = path.join(root, f);
    if (/(^|\/)\.env(\.|$)/.test(f) && !/\.example$/.test(f)) { bad++; console.error(`✗ ${f}: i file .env non vanno nel repository`); }
    if (/\.(png|woff2|ico|jpg|webp|xlsx)$/.test(f) || !fs.existsSync(p) || !fs.statSync(p).isFile()) continue;
    for (const t of cerca(fs.readFileSync(p, "utf8"))) { bad++; console.error(`✗ ${f}:${t.riga}: ${t.nome}`); }
  }
  if (bad) { console.error(`\n${bad} possibili segreti: toglili e, se sono già stati pubblicati, rigenerali dal pannello del servizio.`); process.exit(1); }
  console.log(`Nessuna chiave segreta in ${files.length} file.`);
}
