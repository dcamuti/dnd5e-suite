// Aggiornamenti dell'app: controllo dell'ultima Release su GitHub (latest.json, firmato con la chiave del progetto),
// poi, se l'utente accetta, scaricamento, installazione e riavvio. Le pagine chiamano questi comandi (common/app-agg.js).
use serde::Serialize;
use std::sync::Mutex;
use tauri::{AppHandle, State};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Agg {
    pronto: Mutex<Option<Update>>,
}

#[derive(Serialize)]
pub struct Nuova {
    version: String,
    attuale: String,
    notes: String,
    date: String,
}

#[tauri::command]
pub fn agg_versione(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

/* None: già aggiornata (o nessuna connessione: in quel caso un errore, che la pagina ignora se il controllo è automatico) */
#[tauri::command]
pub async fn agg_controlla(app: AppHandle, st: State<'_, Agg>) -> Result<Option<Nuova>, String> {
    let up = app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())?;
    let out = up.as_ref().map(|u| Nuova {
        version: u.version.clone(),
        attuale: u.current_version.clone(),
        notes: u.body.clone().unwrap_or_default(),
        date: u.date.map(|d| d.to_string()).unwrap_or_default(),
    });
    *st.pronto.lock().unwrap() = up;
    Ok(out)
}

/* scarica, verifica la firma, installa (l'installer per utente non chiede nulla) e riavvia */
#[tauri::command]
pub async fn agg_installa(app: AppHandle, st: State<'_, Agg>) -> Result<(), String> {
    let up = st.pronto.lock().unwrap().take().ok_or("nessun aggiornamento pronto: ripeti il controllo")?;
    up.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
    app.restart()
}
