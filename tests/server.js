// Server statico minimo per i test: serve la radice del repository su http://localhost:4173 (nessuna dipendenza).
const http = require("http"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, ".."), TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const serve = (req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = path.normalize(path.join(ROOT, p));
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end("non trovato"); return; }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); fs.createReadStream(f).pipe(res);
};
if (require.main === module) http.createServer(serve).listen(4173, () => console.log("server di test su http://localhost:4173"));
module.exports = { serve };   // tests/14-offline apre un server suo, da spegnere davvero
