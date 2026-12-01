// Antro del Master: la suite (gli stessi file del sito) in una finestra nativa di Windows.
// Tutto il resto lo fanno le pagine; qui si gestiscono solo le finestre:
// - window.open (vista giocatori delle Mappe, iniziativa degli Incontri, mappa aperta dal tracker) apre una
//   nuova finestra dell'app, che si può trascinare sulla TV;
// - i collegamenti a siti esterni si aprono nel browser predefinito, non dentro l'app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::webview::{NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

const TITLE: &str = "Antro del Master";
static NEXT: AtomicUsize = AtomicUsize::new(1);

/* pagine dell'app: https://tauri.localhost su Windows (tauri://localhost altrove); about:blank per le finestre scritte dalla pagina */
fn is_app_url(url: &Url) -> bool {
    match url.scheme() {
        "about" | "tauri" => true,
        "http" | "https" => url.host_str() == Some("tauri.localhost"),
        _ => false,
    }
}

/* finestra dell'app; quelle aperte da window.open prendono il titolo della pagina (es. «📺 Taverna · Vista giocatori») */
fn build_window(app: &AppHandle, label: &str, url: WebviewUrl, features: Option<NewWindowFeatures>) -> tauri::Result<WebviewWindow> {
    let handle = app.clone();
    /* stessa origine per tutte le finestre (https://tauri.localhost): i dati della suite stanno lì, non va mai cambiata */
    let mut b = WebviewWindowBuilder::new(app, label, url)
        .title(TITLE)
        .use_https_scheme(true)
        .on_new_window(move |url, features| {
            if !is_app_url(&url) {
                let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                return NewWindowResponse::Deny;
            }
            let label = format!("finestra-{}", NEXT.fetch_add(1, Ordering::Relaxed));
            match build_window(&handle, &label, WebviewUrl::External("about:blank".parse().unwrap()), Some(features)) {
                Ok(window) => NewWindowResponse::Create { window },
                Err(_) => NewWindowResponse::Deny,
            }
        });
    if let Some(f) = features {
        b = b.window_features(f).on_document_title_changed(|w, t| {
            let _ = w.set_title(if t.trim().is_empty() { TITLE } else { t.as_str() });
        });
    } else {
        b = b.inner_size(1400.0, 900.0).min_inner_size(900.0, 600.0).maximized(true);
    }
    b.build()
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            build_window(app.handle(), "main", WebviewUrl::App("index.html".into()), None)?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Antro del Master");
}
