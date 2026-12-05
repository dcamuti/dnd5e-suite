// Dati su file: la cartella scelta dall'utente (anche sincronizzata con OneDrive) contiene una copia sempre aggiornata dei dati
// della suite, scritta dalle pagine (common/app-dati.js) con i comandi qui sotto.
//
//   <cartella>/antro.json              dati comuni a tutte le campagne e registro delle campagne
//   <cartella>/campagne/<id>.json      una campagna
//   <cartella>/immagini/indice.json    elenco delle immagini della libreria; i file sono accanto (<id>.png …)
//   <cartella>/backup/<data_ora>/      copia di antro.json, campagne/ e indice delle immagini a ogni avvio (le ultime 10)
//
// Le pagine indicano sempre percorsi relativi alla cartella: niente percorsi assoluti né «..».
// Modifiche da un altro PC: per ogni file si ricorda la data di modifica letta o scritta da questa app; se all'atto di scrivere
// il file ha una data diversa, qualcun altro l'ha cambiato e la scrittura si ferma (conflict) finché la pagina non decide.
use base64::Engine;
use serde::Serialize;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;

pub const BACKUP_KEEP: usize = 10;
const SETTINGS: &str = "impostazioni.json";

#[derive(Default)]
pub struct Dati {
    cartella: Mutex<Option<PathBuf>>,
    noti: Mutex<HashMap<String, u128>>,
    avviata: Mutex<bool>,
}

#[derive(Serialize)]
pub struct Info {
    cartella: Option<String>,
    prima: bool,
}
#[derive(Serialize)]
pub struct Letto {
    text: String,
    mtime: u128,
}
#[derive(Serialize)]
pub struct Scritto {
    ok: bool,
    conflict: bool,
    mtime: u128,
}
#[derive(Serialize)]
pub struct Voce {
    name: String,
    mtime: u128,
}

fn err<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

/* percorso relativo sicuro: solo nomi normali separati da «/», niente radici, «..», unità o barre rovesciate */
pub fn rel_ok(rel: &str) -> bool {
    let p = Path::new(rel);
    !rel.is_empty() && !rel.contains(['\\', ':']) && p.components().all(|c| matches!(c, Component::Normal(_)))
}

fn mtime(p: &Path) -> u128 {
    fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_millis()).unwrap_or(0)
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join(SETTINGS))
}

/* cartella dei dati salvata nelle impostazioni dell'app */
pub fn load_folder(app: &AppHandle) -> Option<PathBuf> {
    let txt = fs::read_to_string(settings_path(app)?).ok()?;
    let v: serde_json::Value = serde_json::from_str(&txt).ok()?;
    let p = PathBuf::from(v.get("cartella")?.as_str()?);
    if p.is_dir() { Some(p) } else { None }
}

fn save_folder(app: &AppHandle, p: &Path) -> Result<(), String> {
    let sp = settings_path(app).ok_or("cartella delle impostazioni non disponibile")?;
    if let Some(d) = sp.parent() {
        fs::create_dir_all(d).map_err(err)?;
    }
    fs::write(sp, serde_json::json!({ "cartella": p.to_string_lossy() }).to_string()).map_err(err)
}

fn prepare(dir: &Path) -> Result<(), String> {
    for sub in ["campagne", "immagini", "backup"] {
        fs::create_dir_all(dir.join(sub)).map_err(err)?;
    }
    Ok(())
}

/* copia di sicurezza all'avvio: antro.json, campagne/ e indice delle immagini (le immagini non cambiano e non si copiano) */
pub fn backup(dir: &Path, stamp: &str) -> Result<(), String> {
    let main = dir.join("antro.json");
    if !main.is_file() {
        return Ok(());
    }
    let dst = dir.join("backup").join(stamp);
    fs::create_dir_all(dst.join("campagne")).map_err(err)?;
    fs::copy(&main, dst.join("antro.json")).map_err(err)?;
    if let Ok(rd) = fs::read_dir(dir.join("campagne")) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().map(|x| x == "json").unwrap_or(false) {
                let _ = fs::copy(&p, dst.join("campagne").join(e.file_name()));
            }
        }
    }
    let idx = dir.join("immagini").join("indice.json");
    if idx.is_file() {
        let _ = fs::copy(idx, dst.join("indice-immagini.json"));
    }
    prune(&dir.join("backup"), BACKUP_KEEP);
    Ok(())
}

/* tiene solo le copie più recenti (i nomi sono date e ore, quindi l'ordine alfabetico è quello cronologico) */
pub fn prune(dir: &Path, keep: usize) {
    let mut names: Vec<_> = fs::read_dir(dir).map(|rd| rd.flatten().filter(|e| e.path().is_dir()).map(|e| e.path()).collect()).unwrap_or_default();
    names.sort();
    while names.len() > keep {
        let _ = fs::remove_dir_all(names.remove(0));
    }
}

/* data e ora locali in forma ordinabile: AAAA-MM-GG_HH-MM-SS */
fn stamp() -> String {
    chrono::Local::now().format("%Y-%m-%d_%H-%M-%S").to_string()
}

/* all'avvio dell'app: cartella dalle impostazioni e copia di sicurezza */
pub fn startup(app: &AppHandle) {
    let st: State<Dati> = app.state();
    if let Some(dir) = load_folder(app) {
        let _ = prepare(&dir);
        let _ = backup(&dir, &stamp());
        *st.cartella.lock().unwrap() = Some(dir);
    }
}

fn path_of(st: &State<Dati>, rel: &str) -> Result<PathBuf, String> {
    if !rel_ok(rel) {
        return Err("percorso non valido".into());
    }
    let dir = st.cartella.lock().unwrap().clone().ok_or("nessuna cartella dei dati")?;
    Ok(dir.join(rel))
}

#[tauri::command]
pub fn dati_info(st: State<Dati>) -> Info {
    let mut a = st.avviata.lock().unwrap();
    let prima = !*a;
    *a = true;
    Info { cartella: st.cartella.lock().unwrap().as_ref().map(|p| p.to_string_lossy().into_owned()), prima }
}

/* finestra di Windows per scegliere la cartella; la scelta vale da subito e resta nelle impostazioni */
#[tauri::command]
pub async fn dati_scegli(app: AppHandle, st: State<'_, Dati>) -> Result<Option<String>, String> {
    let Some(fp) = app.dialog().file().set_title("Cartella dei dati di Antro del Master").blocking_pick_folder() else {
        return Ok(None);
    };
    let dir = fp.into_path().map_err(err)?;
    prepare(&dir)?;
    save_folder(&app, &dir)?;
    *st.cartella.lock().unwrap() = Some(dir.clone());
    st.noti.lock().unwrap().clear();
    Ok(Some(dir.to_string_lossy().into_owned()))
}

#[tauri::command]
pub fn dati_apri(app: AppHandle, st: State<Dati>) -> Result<(), String> {
    let dir = st.cartella.lock().unwrap().clone().ok_or("nessuna cartella dei dati")?;
    app.opener().open_path(dir.to_string_lossy(), None::<&str>).map_err(err)
}

#[tauri::command]
pub fn dati_leggi(rel: String, st: State<Dati>) -> Result<Option<Letto>, String> {
    let p = path_of(&st, &rel)?;
    if !p.is_file() {
        return Ok(None);
    }
    let text = fs::read_to_string(&p).map_err(err)?;
    let m = mtime(&p);
    st.noti.lock().unwrap().insert(rel, m);
    Ok(Some(Letto { text, mtime: m }))
}

/* scrittura sicura (file temporaneo e rinomina); niente se il contenuto è già quello; conflict se il file è cambiato da fuori */
#[tauri::command]
pub fn dati_scrivi(rel: String, text: String, force: bool, st: State<Dati>) -> Result<Scritto, String> {
    let p = path_of(&st, &rel)?;
    let mut noti = st.noti.lock().unwrap();
    if p.is_file() {
        let now = mtime(&p);
        if !force && noti.get(&rel).map(|k| *k != now).unwrap_or(false) {
            return Ok(Scritto { ok: false, conflict: true, mtime: now });
        }
        if fs::read_to_string(&p).map(|t| t == text).unwrap_or(false) {
            noti.insert(rel, now);
            return Ok(Scritto { ok: true, conflict: false, mtime: now });
        }
    }
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(err)?;
    }
    scrivi_sicuro(&p, text.as_bytes())?;
    let m = mtime(&p);
    noti.insert(rel, m);
    Ok(Scritto { ok: true, conflict: false, mtime: m })
}

#[tauri::command]
pub fn dati_leggi_bin(rel: String, st: State<Dati>) -> Result<Option<String>, String> {
    let p = path_of(&st, &rel)?;
    if !p.is_file() {
        return Ok(None);
    }
    Ok(Some(base64::engine::general_purpose::STANDARD.encode(fs::read(p).map_err(err)?)))
}

#[tauri::command]
pub fn dati_scrivi_bin(rel: String, b64: String, st: State<Dati>) -> Result<(), String> {
    let p = path_of(&st, &rel)?;
    if p.is_file() {
        return Ok(());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(b64.as_bytes()).map_err(err)?;
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(err)?;
    }
    scrivi_sicuro(&p, &bytes)
}

/* scrittura che non lascia mai un file a metà: file temporaneo scritto fino in fondo sul disco (sync_all), poi rinominato.
   Un'immagine interrotta a metà resterebbe per sempre, perché chi sincronizza la salta se il nome c'è già. */
fn scrivi_sicuro(p: &Path, dati: &[u8]) -> Result<(), String> {
    let tmp = p.with_extension("tmp");
    let fatto = (|| -> std::io::Result<()> {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(dati)?;
        f.sync_all()?;
        drop(f);
        fs::rename(&tmp, p)
    })();
    if fatto.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    fatto.map_err(err)
}

#[tauri::command]
pub fn dati_elenco(rel: String, st: State<Dati>) -> Result<Vec<Voce>, String> {
    let p = path_of(&st, &rel)?;
    Ok(fs::read_dir(p)
        .map(|rd| rd.flatten().filter(|e| e.path().is_file()).map(|e| Voce { name: e.file_name().to_string_lossy().into_owned(), mtime: mtime(&e.path()) }).collect())
        .unwrap_or_default())
}

/* solo file di campagne e immagini rimossi dalla suite (le copie restano nei backup) */
#[tauri::command]
pub fn dati_elimina(rel: String, st: State<Dati>) -> Result<(), String> {
    if !(rel.starts_with("campagne/") || rel.starts_with("immagini/")) {
        return Err("si possono eliminare solo campagne e immagini".into());
    }
    let p = path_of(&st, &rel)?;
    if p.is_file() {
        fs::remove_file(p).map_err(err)?;
    }
    st.noti.lock().unwrap().remove(&rel);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn percorsi() {
        assert!(rel_ok("antro.json"));
        assert!(rel_ok("campagne/cmp_1.json"));
        assert!(!rel_ok("../fuori.json"));
        assert!(!rel_ok("campagne/../../x"));
        assert!(!rel_ok("/etc/passwd"));
        assert!(!rel_ok("C:\\Windows\\x"));
        assert!(!rel_ok(""));
    }
    #[test]
    fn backup_e_pulizia() {
        let dir = std::env::temp_dir().join(format!("antro-test-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        prepare(&dir).unwrap();
        fs::write(dir.join("antro.json"), "{}").unwrap();
        fs::write(dir.join("campagne").join("c1.json"), "{}").unwrap();
        for i in 0..13 {
            backup(&dir, &format!("2026-01-{:02}_00-00-00", i + 1)).unwrap();
        }
        let mut b: Vec<_> = fs::read_dir(dir.join("backup")).unwrap().flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect();
        b.sort();
        assert_eq!(b.len(), BACKUP_KEEP);
        assert_eq!(b[0], "2026-01-04_00-00-00");
        assert!(dir.join("backup").join("2026-01-13_00-00-00").join("campagne").join("c1.json").is_file());
        let _ = fs::remove_dir_all(&dir);
    }
}
