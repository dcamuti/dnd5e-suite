// Accesso all'account dall'app. Google non permette l'accesso da finestre incorporate: si apre il browser di sistema,
// che alla fine torna su un piccolo indirizzo locale (http://127.0.0.1:<porta>/accesso/<numero casuale>) aperto solo per quel momento.
// Da lì arriva un codice monouso, che la pagina scambia con la sessione: vale solo insieme al «verificatore» rimasto nella pagina (PKCE),
// quindi da solo non serve a nessuno. Qui non passano né password né sessioni.

use std::sync::Mutex;
use std::time::Duration;
use tauri::{AppHandle, Url};
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

const ATTESA: Duration = Duration::from_secs(300);
const LETTURA: Duration = Duration::from_secs(5);
const RICHIESTA_MAX: usize = 8192;

/* un solo accesso alla volta: quello nuovo annulla il precedente */
#[derive(Default)]
pub struct Accesso {
    annulla: Mutex<Option<oneshot::Sender<()>>>,
}

/* si apre solo la pagina di accesso del servizio, senza un ritorno deciso dalla pagina */
fn controlla(indirizzo: &str) -> Result<Url, String> {
    let u = Url::parse(indirizzo).map_err(|_| "Indirizzo di accesso non valido".to_string())?;
    let host = u.host_str().unwrap_or("");
    let ok = u.scheme() == "https"
        && host.ends_with(".supabase.co")
        && u.port().is_none()
        && u.username().is_empty()
        && u.password().is_none()
        && u.path() == "/auth/v1/authorize"
        && !u.query_pairs().any(|(k, _)| k == "redirect_to");
    if ok { Ok(u) } else { Err("Indirizzo di accesso non valido".into()) }
}

/* dalla prima riga della richiesta: Some(Ok(codice)), Some(Err(motivo)), oppure None se non è il ritorno atteso */
fn esito(riga: &str, percorso: &str) -> Option<Result<String, String>> {
    let mut p = riga.split(' ');
    if p.next() != Some("GET") {
        return None;
    }
    let u = Url::parse("http://127.0.0.1").ok()?.join(p.next()?).ok()?;
    if u.path() != percorso {
        return None;
    }
    let val = |n: &str| u.query_pairs().find(|(k, _)| k == n).map(|(_, v)| v.into_owned());
    if let Some(c) = val("code").filter(|c| !c.is_empty()) {
        return Some(Ok(c));
    }
    let e = val("error_description").or_else(|| val("error"))?;
    Some(Err(e.chars().take(200).collect()))
}

async fn rispondi(c: &mut TcpStream, stato: &str, testo: &str) {
    let corpo = format!("<!DOCTYPE html><html lang=\"it\"><meta charset=\"utf-8\"><title>Antro del Master</title><body style=\"font:18px Georgia,serif;background:#16100b;color:#ece2d0;text-align:center;padding:20vh 20px\">{testo}</body></html>");
    let r = format!(
        "HTTP/1.1 {stato}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{corpo}",
        corpo.len()
    );
    let _ = c.write_all(r.as_bytes()).await;
    let _ = c.shutdown().await;
}

/* la prima riga della richiesta; None se non arriva in tempo o è troppo lunga */
async fn prima_riga(c: &mut TcpStream) -> Option<String> {
    let leggi = async {
        let mut buf = Vec::new();
        let mut b = [0u8; 1024];
        while !buf.windows(4).any(|w| w == b"\r\n\r\n") {
            let n = c.read(&mut b).await.ok()?;
            if n == 0 || buf.len() + n > RICHIESTA_MAX {
                return None;
            }
            buf.extend_from_slice(&b[..n]);
        }
        String::from_utf8_lossy(&buf).lines().next().map(str::to_string)
    };
    tokio::time::timeout(LETTURA, leggi).await.ok().flatten()
}

/* ascolta finché arriva il ritorno giusto; ogni collegamento è seguito a parte, così uno lento non blocca gli altri */
async fn attendi(l: TcpListener, percorso: String) -> Result<String, String> {
    let (tx, mut rx) = tokio::sync::mpsc::channel(1);
    loop {
        tokio::select! {
            r = rx.recv() => return r.unwrap_or_else(|| Err("Accesso interrotto".into())),
            a = l.accept() => {
                let Ok((mut c, _)) = a else { continue };
                let (tx, percorso) = (tx.clone(), percorso.clone());
                tokio::spawn(async move {
                    let Some(riga) = prima_riga(&mut c).await else { return };
                    match esito(&riga, &percorso) {
                        None => rispondi(&mut c, "404 Not Found", "Pagina non trovata.").await,
                        Some(r) => {
                            rispondi(&mut c, "200 OK", if r.is_ok() { "Fatto: puoi chiudere questa scheda e tornare all'app." } else { "Accesso non riuscito: torna all'app e riprova." }).await;
                            let _ = tx.send(r).await;
                        }
                    }
                });
            }
        }
    }
}

/* apre il browser sulla pagina di accesso e restituisce il codice monouso.
   «nonce» lo sceglie la pagina: rende imprevedibile l'indirizzo di ritorno */
#[tauri::command]
pub async fn accesso_browser(app: AppHandle, st: tauri::State<'_, Accesso>, indirizzo: String, nonce: String) -> Result<String, String> {
    let mut u = controlla(&indirizzo)?;
    if nonce.len() < 16 || nonce.len() > 128 || !nonce.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Richiesta di accesso non valida".into());
    }
    let (tx, rx) = oneshot::channel();
    *st.annulla.lock().unwrap() = Some(tx);
    let l = TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
    let porta = l.local_addr().map_err(|e| e.to_string())?.port();
    let percorso = format!("/accesso/{nonce}");
    u.query_pairs_mut().append_pair("redirect_to", &format!("http://127.0.0.1:{porta}{percorso}"));
    app.opener().open_url(u.as_str(), None::<&str>).map_err(|e| format!("Browser non aperto: {e}"))?;
    tokio::select! {
        r = tokio::time::timeout(ATTESA, attendi(l, percorso)) => r.unwrap_or_else(|_| Err("Tempo scaduto: riprova l'accesso".into())),
        _ = rx => Err("Accesso annullato".into()),
    }
}

#[tauri::command]
pub fn accesso_annulla(st: tauri::State<'_, Accesso>) {
    st.annulla.lock().unwrap().take();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_la_pagina_di_accesso() {
        assert!(controlla("https://abc.supabase.co/auth/v1/authorize?provider=google").is_ok());
        for no in [
            "http://abc.supabase.co/auth/v1/authorize",
            "https://abc.supabase.co.altro.sito/auth/v1/authorize",
            "https://supabase.co@altro.sito/auth/v1/authorize",
            "https://x:y@abc.supabase.co/auth/v1/authorize",
            "https://abc.supabase.co:8443/auth/v1/authorize",
            "https://abc.supabase.co/auth/v1/logout",
            "https://abc.supabase.co/auth/v1/authorize?redirect_to=https://altro.sito",
            "file:///C:/Windows/notepad.exe",
            "",
        ] {
            assert!(controlla(no).is_err(), "{no}");
        }
    }

    #[test]
    fn legge_il_ritorno() {
        let p = "/accesso/abc";
        assert_eq!(esito("GET /accesso/abc?code=x-1 HTTP/1.1", p), Some(Ok("x-1".into())));
        assert_eq!(esito("GET /accesso/abc?error=access_denied&error_description=No+grazie HTTP/1.1", p), Some(Err("No grazie".into())));
        assert_eq!(esito("GET /accesso/abc HTTP/1.1", p), None);
        assert_eq!(esito("GET /accesso/altro?code=x HTTP/1.1", p), None);
        assert_eq!(esito("POST /accesso/abc?code=x HTTP/1.1", p), None);
        assert_eq!(esito("GET /favicon.ico HTTP/1.1", p), None);
        assert_eq!(esito("", p), None);
    }

    /* un collegamento muto e richieste estranee non fermano né falsano l'attesa */
    #[tokio::test]
    async fn ritorno_vero() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = l.local_addr().unwrap();
        let t = tokio::spawn(attendi(l, "/accesso/abc".into()));
        let _muto = TcpStream::connect(addr).await.unwrap();
        async fn get(addr: std::net::SocketAddr, p: &str) -> String {
            let mut c = TcpStream::connect(addr).await.unwrap();
            c.write_all(format!("GET {p} HTTP/1.1\r\nHost: x\r\n\r\n").as_bytes()).await.unwrap();
            let mut s = String::new();
            c.read_to_string(&mut s).await.unwrap();
            s
        }
        assert!(get(addr, "/favicon.ico").await.starts_with("HTTP/1.1 404"));
        assert!(get(addr, "/accesso/sbagliato?code=falso").await.starts_with("HTTP/1.1 404"));
        let r = get(addr, "/accesso/abc?code=vero").await;
        assert!(r.starts_with("HTTP/1.1 200") && r.contains("puoi chiudere") && !r.contains("vero"), "{r}");
        assert_eq!(t.await.unwrap(), Ok("vero".into()));
    }
}
