// Il tavolo: i giocatori seguono la partita dal proprio telefono o tablet, sulla rete di casa.
// L'app avvia un piccolo server HTTP (porta 7337, o la prima libera fino a 7346) che serve:
// - le pagine della suite (gli stessi file dell'app): il telefono apre /tavolo/?k=<codice>;
// - /ws?k=<codice>: WebSocket da cui il telefono riceve i dati, già filtrati dalla pagina del master (common/tavolo.js);
// - /img/<id>?k=<codice>: le immagini che il master ha messo a disposizione di quel codice.
// Ogni codice corrisponde a un «ruolo» (un PG, o lo spettatore). Il server non sa nulla di mappe o schede: tiene
// per ogni ruolo l'ultimo messaggio di ogni tipo, da mandare a chi si collega dopo, e inoltra quelli nuovi.
// Chi non ha un codice valido non riceve dati. Il server si spegne con «Chiudi il tavolo» o chiudendo l'app.
// Dal telefono arrivano solo richieste (PF, slot, tiri…): il server le mette in coda col ruolo di chi le ha mandate,
// senza interpretarle; la pagina del master le prende con tavolo_richieste, le controlla e decide se applicarle.

use axum::extract::ws::{Message, Utf8Bytes, WebSocket, WebSocketUpgrade};
use axum::extract::{Path, Query, State};
use axum::http::{header, StatusCode, Uri};
use axum::response::{IntoResponse, Redirect, Response};
use axum::routing::get;
use axum::Router;
use base64::Engine;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::net::IpAddr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::AppHandle;
use tokio::sync::{mpsc, oneshot};

pub const PORTA: u16 = 7337;
const PORTE: u16 = 10;
/* richieste dai telefoni: al massimo 1 KB l'una, 200 in coda, 10 al secondo per collegamento */
const RICH_LEN: usize = 1024;
const RICH_MAX: usize = 200;
/* collegamenti aperti con lo stesso codice (telefono e tablet dello stesso giocatore, ricollegamenti) */
const COLL_MAX: usize = 4;
const RICH_SEC: usize = 10;

#[derive(Default)]
pub struct Tavolo {
    srv: Mutex<Option<Server>>,
}

struct Server {
    porta: u16,
    stop: Option<oneshot::Sender<()>>,
    sh: Arc<Shared>,
}

struct Client {
    id: u64,
    ruolo: String,
    tok: String,
    tx: mpsc::UnboundedSender<Utf8Bytes>,
}

struct Img {
    mime: String,
    data: Vec<u8>,
    ruoli: HashSet<String>,
}

#[derive(Default)]
pub struct Shared {
    app: Option<AppHandle>,
    /* codice → ruolo */
    keys: Mutex<HashMap<String, String>>,
    /* ruolo → ultimi messaggi per tipo, nell'ordine in cui sono arrivati la prima volta */
    cache: Mutex<HashMap<String, Vec<(String, Utf8Bytes)>>>,
    clients: Mutex<Vec<Client>>,
    /* richieste dai telefoni: (ruolo, testo), in attesa che la pagina del master le prenda */
    richieste: Mutex<std::collections::VecDeque<(String, String)>>,
    imgs: Mutex<HashMap<String, Img>>,
    next: AtomicU64,
}

impl Shared {
    fn ruolo(&self, tok: &str) -> Option<String> {
        if tok.is_empty() {
            return None;
        }
        self.keys.lock().unwrap().get(tok).cloned()
    }
    /* nuovi codici: chi era collegato con un codice non più valido (o passato a un altro ruolo) viene scollegato */
    fn set_keys(&self, k: HashMap<String, String>) {
        let mut keys = self.keys.lock().unwrap();
        *keys = k;
        self.clients.lock().unwrap().retain(|c| keys.get(&c.tok) == Some(&c.ruolo));
    }
    /* invia a tutti i ruoli indicati; con tieni il messaggio resta per chi si collega dopo (sostituisce quello dello stesso tipo) */
    fn invia(&self, ruoli: &[String], tipo: &str, dati: &str, tieni: bool) -> usize {
        let msg = Utf8Bytes::from(dati);
        let mut cache = self.cache.lock().unwrap();
        let clients = self.clients.lock().unwrap();
        let mut n = 0;
        for r in ruoli {
            if tieni {
                let v = cache.entry(r.clone()).or_default();
                match v.iter_mut().find(|(t, _)| t == tipo) {
                    Some(x) => x.1 = msg.clone(),
                    None => v.push((tipo.to_string(), msg.clone())),
                }
            }
            for c in clients.iter().filter(|c| &c.ruolo == r) {
                if c.tx.send(msg.clone()).is_ok() {
                    n += 1;
                }
            }
        }
        n
    }
    /* registra un nuovo dispositivo e restituisce ciò che deve ricevere subito */
    fn entra(&self, ruolo: &str, tok: &str, tx: mpsc::UnboundedSender<Utf8Bytes>) -> (u64, Vec<Utf8Bytes>) {
        let cache = self.cache.lock().unwrap();
        let mut clients = self.clients.lock().unwrap();
        let id = self.next.fetch_add(1, Ordering::Relaxed);
        clients.push(Client { id, ruolo: ruolo.to_string(), tok: tok.to_string(), tx });
        (id, cache.get(ruolo).map(|v| v.iter().map(|(_, m)| m.clone()).collect()).unwrap_or_default())
    }
    /* una richiesta dal telefono: piccola, e la coda non cresce oltre RICH_MAX (si perdono le più vecchie) */
    fn richiesta(&self, ruolo: &str, testo: &str) -> bool {
        if testo.len() > RICH_LEN || ruolo.is_empty() {
            return false;
        }
        let mut q = self.richieste.lock().unwrap();
        while q.len() >= RICH_MAX {
            q.pop_front();
        }
        q.push_back((ruolo.to_string(), testo.to_string()));
        true
    }
    fn collegati_tok(&self, tok: &str) -> usize {
        self.clients.lock().unwrap().iter().filter(|c| c.tok == tok).count()
    }
    fn esce(&self, id: u64) {
        self.clients.lock().unwrap().retain(|c| c.id != id);
    }
    fn collegati(&self) -> HashMap<String, usize> {
        let mut out = HashMap::new();
        for c in self.clients.lock().unwrap().iter() {
            *out.entry(c.ruolo.clone()).or_insert(0) += 1;
        }
        out
    }
}

/* indirizzi IPv4 della rete di casa: prima quello della connessione principale */
fn indirizzi() -> Vec<String> {
    let mut v: Vec<String> = Vec::new();
    if let Ok(IpAddr::V4(a)) = local_ip_address::local_ip() {
        if !a.is_loopback() {
            v.push(a.to_string());
        }
    }
    if let Ok(list) = local_ip_address::list_afinet_netifas() {
        for (_, ip) in list {
            if let IpAddr::V4(a) = ip {
                let s = a.to_string();
                if a.is_private() && !v.contains(&s) {
                    v.push(s);
                }
            }
        }
    }
    v
}

/* percorso di un file dell'app chiesto dal telefono; None se non va servito */
fn percorso(p: &str) -> Option<String> {
    let p = p.trim_start_matches('/');
    if p.split('/').any(|s| s == ".." || s == ".") || p.contains('\\') || p.contains(':') {
        return None;
    }
    if p.is_empty() || p.ends_with('/') {
        return Some(format!("{p}index.html"));
    }
    Some(p.to_string())
}

async fn statico(State(sh): State<Arc<Shared>>, uri: Uri) -> Response {
    let path = uri.path();
    let q = uri.query().map(|q| format!("?{q}")).unwrap_or_default();
    if path == "/" {
        return Redirect::temporary(&format!("/tavolo/{q}")).into_response();
    }
    /* «//altro.sito/x» diventerebbe un rimando a un altro sito */
    if path.starts_with("//") {
        return StatusCode::NOT_FOUND.into_response();
    }
    /* cartella senza la barra finale: i collegamenti relativi della pagina ne hanno bisogno */
    let last = path.rsplit('/').next().unwrap_or("");
    if !last.is_empty() && !last.contains('.') {
        return Redirect::temporary(&format!("{path}/{q}")).into_response();
    }
    let (Some(rel), Some(app)) = (percorso(path), sh.app.as_ref()) else {
        return StatusCode::NOT_FOUND.into_response();
    };
    match app.asset_resolver().get(rel) {
        Some(a) => ([(header::CONTENT_TYPE, a.mime_type), (header::CACHE_CONTROL, "no-cache".to_string())], a.bytes).into_response(),
        None => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn img(State(sh): State<Arc<Shared>>, Path(id): Path<String>, Query(q): Query<HashMap<String, String>>) -> Response {
    let Some(ruolo) = sh.ruolo(q.get("k").map(|s| s.as_str()).unwrap_or("")) else {
        return StatusCode::FORBIDDEN.into_response();
    };
    let imgs = sh.imgs.lock().unwrap();
    match imgs.get(&id) {
        Some(i) if i.ruoli.contains(&ruolo) => {
            ([(header::CONTENT_TYPE, i.mime.clone()), (header::CACHE_CONTROL, "no-store".to_string())], i.data.clone()).into_response()
        }
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}

async fn ws(State(sh): State<Arc<Shared>>, Query(q): Query<HashMap<String, String>>, up: WebSocketUpgrade) -> Response {
    let tok = q.get("k").cloned().unwrap_or_default();
    let Some(ruolo) = sh.ruolo(&tok) else {
        return (StatusCode::FORBIDDEN, "Codice del tavolo non valido").into_response();
    };
    if sh.collegati_tok(&tok) >= COLL_MAX {
        return (StatusCode::TOO_MANY_REQUESTS, "Troppi collegamenti con questo codice").into_response();
    }
    /* dal telefono arrivano solo richieste piccole (RICH_LEN): un messaggio enorme non deve nemmeno essere letto */
    up.max_message_size(4 * RICH_LEN).max_frame_size(4 * RICH_LEN).on_upgrade(move |sock| dispositivo(sh, sock, tok, ruolo))
}

/* un telefono collegato: riceve i messaggi del suo ruolo; dal telefono non arriva nulla che cambi i dati (sola lettura) */
async fn dispositivo(sh: Arc<Shared>, mut sock: WebSocket, tok: String, ruolo: String) {
    let (tx, mut rx) = mpsc::unbounded_channel();
    let (id, iniziali) = sh.entra(&ruolo, &tok, tx);
    let mut ok = true;
    for m in iniziali {
        if sock.send(Message::Text(m)).await.is_err() {
            ok = false;
            break;
        }
    }
    let mut battito = tokio::time::interval(Duration::from_secs(20));
    battito.tick().await;
    let mut recenti: std::collections::VecDeque<std::time::Instant> = Default::default();
    while ok {
        tokio::select! {
            m = rx.recv() => match m {
                Some(m) => if sock.send(Message::Text(m)).await.is_err() { break },
                None => break,
            },
            r = sock.recv() => match r {
                None | Some(Err(_)) | Some(Ok(Message::Close(_))) => break,
                Some(Ok(Message::Text(t))) => {
                    let ora = std::time::Instant::now();
                    while recenti.front().is_some_and(|t0| ora.duration_since(*t0) > Duration::from_secs(1)) {
                        recenti.pop_front();
                    }
                    if recenti.len() < RICH_SEC {
                        recenti.push_back(ora);
                        sh.richiesta(&ruolo, t.as_str());
                    }
                }
                Some(Ok(_)) => {}
            },
            _ = battito.tick() => if sock.send(Message::Ping(Default::default())).await.is_err() { break },
        }
    }
    sh.esce(id);
    let _ = sock.send(Message::Close(None)).await;
}

fn router(sh: Arc<Shared>) -> Router {
    Router::new().route("/ws", get(ws)).route("/img/{id}", get(img)).fallback(statico).with_state(sh)
}

fn info(s: &Server) -> Value {
    json!({
        "attivo": true,
        "porta": s.porta,
        "ips": indirizzi(),
        "collegati": s.sh.collegati(),
        "imgs": s.sh.imgs.lock().unwrap().keys().cloned().collect::<Vec<_>>(),
    })
}

/* apre il tavolo (o aggiorna i codici se è già aperto) */
#[tauri::command]
pub async fn tavolo_avvia(app: AppHandle, st: tauri::State<'_, Tavolo>, chiavi: HashMap<String, String>) -> Result<Value, String> {
    let mut g = st.srv.lock().unwrap();
    if let Some(s) = g.as_ref() {
        s.sh.set_keys(chiavi);
        return Ok(info(s));
    }
    let mut errore = String::new();
    let mut trovato = None;
    /* i QR contengono la porta: prima si insiste un po' sulla 7337 (appena chiusa può restare occupata per un attimo) */
    for porta in std::iter::repeat(PORTA).take(5).chain(PORTA + 1..PORTA + PORTE) {
        if porta == PORTA && trovato.is_none() && !errore.is_empty() {
            std::thread::sleep(Duration::from_millis(200));
        }
        match std::net::TcpListener::bind(("0.0.0.0", porta)) {
            Ok(l) => {
                trovato = Some((l, porta));
                break;
            }
            Err(e) => errore = e.to_string(),
        }
    }
    let (l, porta) = trovato.ok_or(format!("Nessuna porta libera tra {} e {}: {errore}", PORTA, PORTA + PORTE - 1))?;
    l.set_nonblocking(true).map_err(|e| e.to_string())?;
    let l = tokio::net::TcpListener::from_std(l).map_err(|e| e.to_string())?;
    let sh = Arc::new(Shared { app: Some(app), ..Default::default() });
    *sh.keys.lock().unwrap() = chiavi;
    let router = router(sh.clone());
    let (tx, rx) = oneshot::channel::<()>();
    tauri::async_runtime::spawn(async move {
        let _ = axum::serve(l, router)
            .with_graceful_shutdown(async {
                let _ = rx.await;
            })
            .await;
    });
    let s = Server { porta, stop: Some(tx), sh };
    let out = info(&s);
    *g = Some(s);
    Ok(out)
}

#[tauri::command]
pub fn tavolo_ferma(st: tauri::State<'_, Tavolo>) {
    if let Some(mut s) = st.srv.lock().unwrap().take() {
        if let Some(tx) = s.stop.take() {
            let _ = tx.send(());
        }
        /* i WebSocket aperti si chiudono quando il loro canale sparisce */
        s.sh.clients.lock().unwrap().clear();
    }
}

#[tauri::command]
pub fn tavolo_stato(st: tauri::State<'_, Tavolo>) -> Value {
    match st.srv.lock().unwrap().as_ref() {
        Some(s) => info(s),
        None => json!({ "attivo": false, "ips": indirizzi() }),
    }
}

/* la pagina del master prende le richieste arrivate dai telefoni (e svuota la coda) */
#[tauri::command]
pub fn tavolo_richieste(st: tauri::State<'_, Tavolo>) -> Vec<(String, String)> {
    match st.srv.lock().unwrap().as_ref() {
        Some(s) => s.sh.richieste.lock().unwrap().drain(..).collect(),
        None => vec![],
    }
}

#[tauri::command]
pub fn tavolo_invia(st: tauri::State<'_, Tavolo>, ruoli: Vec<String>, tipo: String, dati: String, tieni: bool) -> usize {
    match st.srv.lock().unwrap().as_ref() {
        Some(s) => s.sh.invia(&ruoli, &tipo, &dati, tieni),
        None => 0,
    }
}

/* mette a disposizione un'immagine per i ruoli indicati; senza dati cambia solo i ruoli di un'immagine già presente */
#[tauri::command]
pub fn tavolo_img(st: tauri::State<'_, Tavolo>, id: String, mime: String, b64: String, ruoli: Vec<String>) -> Result<(), String> {
    let g = st.srv.lock().unwrap();
    let s = g.as_ref().ok_or("Il tavolo è chiuso")?;
    let mut imgs = s.sh.imgs.lock().unwrap();
    let ruoli: HashSet<String> = ruoli.into_iter().collect();
    if b64.is_empty() {
        let i = imgs.get_mut(&id).ok_or("Immagine non presente")?;
        i.ruoli = ruoli;
        return Ok(());
    }
    let data = base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()).map_err(|e| e.to_string())?;
    imgs.insert(id, Img { mime, data, ruoli });
    Ok(())
}

#[tauri::command]
pub fn tavolo_img_elimina(st: tauri::State<'_, Tavolo>, ids: Vec<String>) {
    if let Some(s) = st.srv.lock().unwrap().as_ref() {
        let mut imgs = s.sh.imgs.lock().unwrap();
        for id in ids {
            imgs.remove(&id);
        }
    }
}

#[tauri::command]
pub fn tavolo_qr(testo: String) -> Result<String, String> {
    let q = qrcode::QrCode::new(testo.as_bytes()).map_err(|e| e.to_string())?;
    Ok(q.render::<qrcode::render::svg::Color>().min_dimensions(220, 220).quiet_zone(true).build())
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn percorsi() {
        assert_eq!(percorso("/tavolo/").as_deref(), Some("tavolo/index.html"));
        assert_eq!(percorso("/maps/index.html").as_deref(), Some("maps/index.html"));
        assert_eq!(percorso("/fonts/a.woff2").as_deref(), Some("fonts/a.woff2"));
        assert!(percorso("/../segreto").is_none());
        assert!(percorso("/maps/../../x").is_none());
        assert!(percorso("/C:/x").is_none());
        assert!(percorso("/a\\b").is_none());
    }

    #[test]
    fn richieste_dai_telefoni() {
        let sh = Shared::default();
        assert!(sh.richiesta("pc1", "{\"a\":\"hp\",\"d\":-5}"));
        assert!(!sh.richiesta("pc1", &"x".repeat(RICH_LEN + 1)));
        assert!(!sh.richiesta("", "{}"));
        for i in 0..(RICH_MAX + 5) {
            sh.richiesta("pc2", &i.to_string());
        }
        let q = sh.richieste.lock().unwrap();
        assert_eq!(q.len(), RICH_MAX);
        assert_eq!(q.back().unwrap().1, (RICH_MAX + 4).to_string());
    }
    #[test]
    fn messaggi_e_codici() {
        let sh = Shared::default();
        sh.set_keys(HashMap::from([("aaa".into(), "pc_1".into()), ("bbb".into(), "spett".into())]));
        assert_eq!(sh.ruolo("aaa").as_deref(), Some("pc_1"));
        assert!(sh.ruolo("").is_none() && sh.ruolo("zzz").is_none());
        sh.invia(&["pc_1".into()], "map", "{\"t\":\"map\",\"v\":1}", true);
        sh.invia(&["pc_1".into()], "trk", "{\"t\":\"trk\"}", true);
        sh.invia(&["pc_1".into()], "map", "{\"t\":\"map\",\"v\":2}", true);
        sh.invia(&["pc_1".into()], "ping", "{\"t\":\"ping\"}", false);
        let (tx, mut rx) = mpsc::unbounded_channel();
        let (_, init) = sh.entra("pc_1", "aaa", tx);
        /* l'ultima mappa al suo posto, prima del tracker; il ping non resta */
        assert_eq!(init.iter().map(|m| m.as_str().to_string()).collect::<Vec<_>>(), vec!["{\"t\":\"map\",\"v\":2}", "{\"t\":\"trk\"}"]);
        assert_eq!(sh.invia(&["spett".into()], "trk", "x", true), 0);
        assert_eq!(sh.invia(&["pc_1".into()], "ping", "p", false), 1);
        assert_eq!(rx.try_recv().unwrap().as_str(), "p");
        assert_eq!(sh.collegati().get("pc_1"), Some(&1));
        /* codice rigenerato: il dispositivo viene scollegato */
        sh.set_keys(HashMap::from([("ccc".into(), "pc_1".into())]));
        assert!(sh.collegati().is_empty());
    }

    /* il server vero su una porta locale: immagini col codice giusto, rimandi, WebSocket con i messaggi tenuti e quelli nuovi */
    #[tokio::test]
    async fn server_vero() {
        use tokio::io::{AsyncReadExt, AsyncWriteExt};
        let sh = Arc::new(Shared::default());
        sh.set_keys(HashMap::from([("abc".into(), "pc_1".into()), ("spe".into(), "spett".into())]));
        sh.invia(&["pc_1".into()], "map", "{\"t\":\"map\"}", true);
        sh.imgs.lock().unwrap().insert("tex_1".into(), Img { mime: "image/png".into(), data: vec![1, 2, 3], ruoli: HashSet::from(["pc_1".to_string()]) });
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = l.local_addr().unwrap();
        let r = router(sh.clone());
        tokio::spawn(async move { axum::serve(l, r).await });
        async fn http(addr: std::net::SocketAddr, req: String) -> (tokio::net::TcpStream, String) {
            let mut c = tokio::net::TcpStream::connect(addr).await.unwrap();
            c.write_all(req.as_bytes()).await.unwrap();
            let mut buf = Vec::new();
            let mut b = [0u8; 1];
            while !buf.ends_with(b"\r\n\r\n") {
                if c.read(&mut b).await.unwrap() == 0 { break; }
                buf.push(b[0]);
            }
            (c, String::from_utf8_lossy(&buf).to_string())
        }
        let get = |p: &str| http(addr, format!("GET {p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n"));
        assert!(get("/img/tex_1?k=abc").await.1.starts_with("HTTP/1.1 200"));
        assert!(get("/img/tex_1?k=spe").await.1.starts_with("HTTP/1.1 404"));
        assert!(get("/img/tex_1?k=zzz").await.1.starts_with("HTTP/1.1 403"));
        assert!(get("/img/tex_1").await.1.starts_with("HTTP/1.1 403"));
        let h = get("/?k=abc").await.1;
        assert!(h.starts_with("HTTP/1.1 307") && h.contains("location: /tavolo/?k=abc"), "{h}");
        assert!(get("/tavolo?k=abc").await.1.contains("location: /tavolo/?k=abc"));
        assert!(get("/../segreto.txt").await.1.starts_with("HTTP/1.1 404"));
        let ws = |k: &str| http(addr, format!("GET /ws?k={k} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n"));
        assert!(ws("zzz").await.1.starts_with("HTTP/1.1 403"));
        let (mut c, h) = ws("abc").await;
        assert!(h.starts_with("HTTP/1.1 101"), "{h}");
        async fn frame(c: &mut tokio::net::TcpStream) -> String {
            let mut hd = [0u8; 2];
            c.read_exact(&mut hd).await.unwrap();
            assert_eq!(hd[0], 0x81);
            let mut p = vec![0u8; (hd[1] & 0x7f) as usize];
            c.read_exact(&mut p).await.unwrap();
            String::from_utf8(p).unwrap()
        }
        assert_eq!(frame(&mut c).await, "{\"t\":\"map\"}");
        tokio::time::sleep(Duration::from_millis(50)).await;
        assert_eq!(sh.collegati().get("pc_1"), Some(&1));
        sh.invia(&["pc_1".into(), "spett".into()], "trk", "{\"t\":\"trk\"}", true);
        assert_eq!(frame(&mut c).await, "{\"t\":\"trk\"}");
        /* codice rigenerato: la connessione si chiude */
        sh.set_keys(HashMap::from([("nuovo".into(), "pc_1".into())]));
        let mut hd = [0u8; 2];
        c.read_exact(&mut hd).await.unwrap();
        assert_eq!(hd[0], 0x88);
    }
}
