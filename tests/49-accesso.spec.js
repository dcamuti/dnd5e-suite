// Accesso all'account (M0): la pagina di prova con un servizio simulato, dal sito e dall'app, e il controllo sulle chiavi segrete.
// Le regole del database si provano a parte (supabase/tests); il ritorno del browser nell'app in src-tauri/src/accesso.rs.
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const { test, expect } = require("./helpers");
const { cerca } = require("../tools/check-segreti.js");
const SB = "https://prova.supabase.co", PAG = "/prova-accesso/index.html";
const b64u = b => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/* la pagina vera, con l'indirizzo e la chiave di un progetto finto; e un servizio che risponde come Supabase */
async function servizio(context, { nega, chiuso = 401 } = {}) {
  const st = { chiamate: [], sfida: "" };
  const html = fs.readFileSync(path.join(__dirname, "..", "prova-accesso", "index.html"), "utf8").replace(/const SB_URL="[^"]*",SB_KEY="[^"]*"/, `const SB_URL="${SB}",SB_KEY="sb_publishable_prova"`);
  await context.route(u => u.pathname === PAG, r => r.fulfill({ contentType: "text/html; charset=utf-8", body: html }));
  await context.route(SB + "/**", async r => {
    const q = r.request(), u = new URL(q.url()), h = q.headers(), cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*, authorization", "Access-Control-Allow-Methods": "*" };
    const dai = (status, d) => r.fulfill({ status, headers: cors, contentType: "application/json", body: d === undefined ? "" : JSON.stringify(d) });
    if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (u.pathname === "/auth/v1/authorize") {
      st.sfida = u.searchParams.get("code_challenge"); st.authorize = u;
      const back = new URL(u.searchParams.get("redirect_to")); if (nega) back.searchParams.set("error_description", "Accesso <b>negato</b>"), back.searchParams.set("error", "access_denied"); else back.searchParams.set("code", "codice-1");
      return r.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(back.href)})</script>` });   // WebKit non accetta rimandi 302 simulati
    }
    st.chiamate.push(q.method() + " " + u.pathname + u.search);
    expect(h.apikey).toBe("sb_publishable_prova");
    if (u.pathname === "/auth/v1/token") {
      const b = q.postDataJSON();
      if (u.searchParams.get("grant_type") === "refresh_token") return b.refresh_token === "rin-1" ? dai(200, { access_token: "tok-2", refresh_token: "rin-2" }) : dai(400, { error_code: "refresh_token_not_found" });
      const ok = b.auth_code === "codice-1" && b64u(crypto.createHash("sha256").update(b.code_verifier).digest()) === st.sfida;
      return ok ? dai(200, { access_token: "tok-1", refresh_token: "rin-1" }) : dai(400, { error_code: "bad_code_verifier" });
    }
    if (u.pathname === "/auth/v1/user") return h.authorization === "Bearer tok-1" ? dai(200, { id: "u1", email: "segreta@example.com" }) : dai(401, {});
    if (u.pathname === "/rest/v1/campagne") return h.authorization === "Bearer tok-2" ? dai(200, []) : dai(chiuso, chiuso === 200 ? [] : { code: "42501" });
    if (u.pathname === "/auth/v1/logout") return dai(204);
    return dai(404, {});
  });
  return st;
}
const OK = ["Lettura del profilo", "Rinnovo della sessione", "Database raggiungibile", "Database chiuso a chi non ha fatto l'accesso", "Uscita"].map(t => "✓ " + t);

test("dal sito: accesso, rinnovo, database e uscita; niente resta nell'indirizzo o nel browser", async ({ page, context }) => {
  const st = await servizio(context);
  await page.goto(PAG); await page.getByRole("button", { name: "Accedi con Google" }).click();
  await expect(page.locator("#msg")).toHaveText("Tutto funziona.");
  await expect(page.locator("#esiti li")).toHaveText(["✓ Accesso con google dal sito", ...OK]);
  expect(st.authorize.searchParams.get("provider")).toBe("google"); expect(st.authorize.searchParams.get("code_challenge_method")).toBe("s256");
  expect(new URL(page.url()).search).toBe("");
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length, document.body.innerText.includes("segreta@")])).toEqual([0, 0, false]);
});

test("dall'app: l'accesso passa dal browser di sistema", async ({ page, context }) => {
  const st = await servizio(context);
  await context.addInitScript(() => { window.__TAURI_INTERNALS__ = { invoke: async (c, a) => { window.__inv = { c, a }; return "codice-1"; } }; });
  await page.goto(PAG);
  /* la sfida la riceve il servizio dal browser esterno: qui la si legge dall'indirizzo passato all'app */
  await page.exposeFunction("__sfida", s => { st.sfida = s; });
  await page.evaluate(() => { const f = window.__TAURI_INTERNALS__.invoke; window.__TAURI_INTERNALS__.invoke = async (c, a) => { await window.__sfida(new URL(a.indirizzo).searchParams.get("code_challenge")); return f(c, a); }; });
  await page.getByRole("button", { name: "Accedi con Discord" }).click();
  await expect(page.locator("#esiti li")).toHaveText(["✓ Accesso con discord dall'app", ...OK]);
  const inv = await page.evaluate(() => window.__inv);
  expect(inv.c).toBe("accesso_browser"); expect(inv.a.nonce).toMatch(/^[\w-]{32}$/); expect(inv.a.indirizzo).toContain(SB + "/auth/v1/authorize?provider=discord"); expect(inv.a.indirizzo).not.toContain("redirect_to");
});

test("accesso negato, ritorno inatteso e database aperto vengono segnalati", async ({ page, context }) => {
  await servizio(context, { nega: true });
  await page.goto(PAG); await page.getByRole("button", { name: "Accedi con Google" }).click();
  await expect(page.locator("#esiti li")).toHaveText(["✗ Accesso: Accesso <b>negato</b>"]);
  await page.goto(PAG + "?code=rubato"); await expect(page.locator("#esiti li")).toHaveText(["✗ Accesso: ritorno inatteso, riprova dall'inizio"]);
  await context.unrouteAll(); await servizio(context, { chiuso: 200 });
  await page.goto(PAG); await page.getByRole("button", { name: "Accedi con Google" }).click();
  await expect(page.locator("#esiti")).toContainText("✗ Database chiuso a chi non ha fatto l'accesso: è aperto!"); await expect(page.locator("#msg")).toContainText("Qualcosa non torna");
});

test("chiavi segrete: riconosciute; quella pubblica è permessa", async () => {
  /* composte a pezzi, altrimenti il controllo segnalerebbe questo stesso file */
  const jwt = role => ["eyJhbGciOiJIUzI1NiJ9", b64u(Buffer.from(JSON.stringify({ role, iss: "supabase" }))), "firma_firma_firma"].join(".");
  for (const s of ["sb_" + "secret_abcdefghijklmnop", jwt("service_role"), "postgres" + "://postgres:parola@db.x.supabase.co:5432/postgres", "GOC" + "SPX-abcdefghijklmnop", "-----BEGIN " + "PRIVATE KEY-----"]) expect(cerca("x\n" + s), s.slice(0, 12)).toHaveLength(1);
  for (const s of ["sb_publishable_abcdefghijklmnop", jwt("anon"), "postgres" + "://postgres:postgres@127.0.0.1:54322/postgres"]) expect(cerca(s), s.slice(0, 12)).toHaveLength(0);
});
