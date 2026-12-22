// Antro del Master: la suite (gli stessi file del sito) in una finestra nativa di Windows.
// Tutto il resto lo fanno le pagine; qui si gestiscono solo le finestre:
// - window.open (vista giocatori delle Mappe, iniziativa degli Incontri, mappa aperta dal tracker) apre una
//   nuova finestra dell'app, che si può trascinare sulla TV;
// - i collegamenti a siti esterni si aprono nel browser predefinito, non dentro l'app;
// - un secondo avvio porta in primo piano l'app già aperta invece di aprirne un'altra;
// - un file salvato (esportazioni, backup) viene segnalato nella pagina con il percorso in cui è finito;
// - dati su file nella cartella scelta dall'utente, con backup a ogni avvio (dati.rs);
// - aggiornamenti dalle Release di GitHub, firmati (agg.rs);
// - l'accesso all'account, che passa dal browser di sistema (accesso.rs);
// - il tavolo: i giocatori seguono la partita dai loro telefoni, sulla rete di casa (tavolo.rs).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod accesso;
mod agg;
mod dati;
mod tavolo;

use std::sync::atomic::{AtomicUsize, Ordering};
use tauri::webview::{DownloadEvent, NewWindowFeatures, NewWindowResponse};
use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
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
        .on_download(|webview, event| {
            if let DownloadEvent::Finished { path, success, .. } = event {
                let msg = match (success, path) {
                    (true, Some(p)) => format!("📥 Salvato: {}", p.display()),
                    (true, None) => "📥 File salvato nella cartella Download".to_string(),
                    (false, _) => "⚠ Salvataggio del file non riuscito".to_string(),
                };
                /* uiNote è la notifica della suite (codice comune); il testo passa come stringa JSON */
                let js = format!("window.uiNote&&uiNote({},6000)", serde_json::to_string(&msg).unwrap_or_default());
                let _ = webview.eval(&js);
            }
            true
        })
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

/* avvio con «--prova-accesso»: apre la pagina che verifica l'accesso all'account (solo per le prove di M0; l'app non deve essere già aperta) */
const PROVA: &str = "--prova-accesso";

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.unminimize();
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(dati::Dati::default())
        .manage(accesso::Accesso::default())
        .manage(agg::Agg::default())
        .manage(tavolo::Tavolo::default())
        .invoke_handler(tauri::generate_handler![
            dati::dati_info, dati::dati_scegli, dati::dati_apri, dati::dati_leggi, dati::dati_scrivi,
            dati::dati_leggi_bin, dati::dati_scrivi_bin, dati::dati_elenco, dati::dati_elimina,
            accesso::accesso_browser, accesso::accesso_annulla,
            agg::agg_versione, agg::agg_controlla, agg::agg_installa,
            tavolo::tavolo_avvia, tavolo::tavolo_ferma, tavolo::tavolo_stato, tavolo::tavolo_invia, tavolo::tavolo_richieste,
            tavolo::tavolo_img, tavolo::tavolo_img_elimina, tavolo::tavolo_qr
        ])
        .setup(|app| {
            dati::startup(app.handle());
            build_window(app.handle(), "main", WebviewUrl::App("index.html".into()), None)?;
            if std::env::args().any(|a| a == PROVA) {
                build_window(app.handle(), "prova-accesso", WebviewUrl::App("prova-accesso/index.html".into()), None)?;
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("errore all'avvio di Antro del Master");
}
