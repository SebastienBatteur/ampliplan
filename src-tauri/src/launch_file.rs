//! Ouverture d'un projet par double-clic (association des extensions `.ampliplan` et `.voltaplan`, déclarée dans
//! tauri.conf.json, `bundle.fileAssociations`), une fenêtre par projet.
//!
//! Windows et Linux passent le chemin du fichier en argument du programme ; une application déjà ouverte reçoit
//! ce chemin par le plugin single-instance (src/lib.rs). macOS l'envoie par un évènement (`RunEvent::Opened`).
//! Dans tous les cas, `open_project` choisit la fenêtre :
//! - le projet est déjà ouvert dans une fenêtre : elle revient au premier plan, rien n'est rouvert ;
//! - une fenêtre n'a encore rien chargé (accueil, rien de modifié) : elle ouvre le projet ;
//! - sinon une nouvelle fenêtre s'ouvre pour lui.
//!
//! Chaque page signale son fichier (`set_window_file`) et prend le projet qui lui est destiné (`take_launch_file`,
//! au démarrage et à chaque évènement `launch-file`).
//!
//! Sécurité : seuls les fichiers de projet existants sont acceptés. Ils deviennent lisibles (`read_file`) et
//! enregistrables, exactement comme un projet choisi dans la boîte « Ouvrir » (`pick_open_path`) : le double-clic
//! est un choix de l'utilisateur dans le système.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, Runtime};

use crate::atomic_save::{allowed_ext, Granted, Readable};

/// Extensions associées à l'application.
pub const ASSOCIATED_EXTS: &[&str] = &["ampliplan", "voltaplan"];
/// Fenêtre ouverte au lancement (tauri.conf.json) ; les suivantes sont « projet-1 », « projet-2 »…
pub const MAIN: &str = "main";

/// Chemin d'un fichier de projet associé, s'il existe.
pub fn project_path(path: &Path) -> Option<PathBuf> {
    let ext = path.extension()?.to_str()?.to_ascii_lowercase();
    if !ASSOCIATED_EXTS.contains(&ext.as_str()) || !path.is_file() {
        return None;
    }
    Some(path.to_path_buf())
}

/// Premier fichier de projet parmi les arguments du programme (le premier argument est le programme lui-même).
pub fn from_args<I: IntoIterator<Item = String>>(args: I) -> Option<PathBuf> {
    args.into_iter().skip(1).find_map(|a| project_path(Path::new(&a)))
}

/// Même fichier ? Chemins résolus quand c'est possible ; sous Windows, casse et barres obliques ignorées.
pub fn same_file(a: &Path, b: &Path) -> bool {
    if a == b {
        return true;
    }
    if let (Ok(x), Ok(y)) = (a.canonicalize(), b.canonicalize()) {
        if x == y {
            return true;
        }
    }
    if cfg!(windows) {
        let norm = |p: &Path| p.to_string_lossy().replace('/', "\\").to_lowercase();
        return norm(a) == norm(b);
    }
    false
}

/// État d'une fenêtre, tel que la page le signale : son fichier, et si elle n'a encore rien chargé ni modifié.
#[derive(Clone, Debug, PartialEq)]
pub struct WindowFile {
    pub path: Option<PathBuf>,
    pub blank: bool,
}

/// Fenêtre qui n'a encore rien signalé (elle démarre) : vide.
impl Default for WindowFile {
    fn default() -> Self {
        WindowFile { path: None, blank: true }
    }
}

/// Où ouvrir un projet.
#[derive(Debug, PartialEq)]
pub enum Target {
    /// Déjà ouvert dans cette fenêtre : la ramener au premier plan.
    Focus(String),
    /// Fenêtre vide : y ouvrir le projet.
    Reuse(String),
    /// Nouvelle fenêtre.
    New,
}

/// Choix de la fenêtre (`windows` : étiquette et état de chaque fenêtre ouverte, dans l'ordre de préférence).
pub fn choose(windows: &[(String, WindowFile)], path: &Path) -> Target {
    if let Some((label, _)) = windows.iter().find(|(_, w)| w.path.as_deref().is_some_and(|p| same_file(p, path))) {
        return Target::Focus(label.clone());
    }
    match windows.iter().find(|(_, w)| w.blank && w.path.is_none()) {
        Some((label, _)) => Target::Reuse(label.clone()),
        None => Target::New,
    }
}

/// Fichiers des fenêtres et projets en attente d'ouverture, par étiquette de fenêtre.
#[derive(Default)]
pub struct ProjectWindows {
    files: Mutex<HashMap<String, WindowFile>>,
    pending: Mutex<HashMap<String, PathBuf>>,
    next: AtomicUsize,
}

impl ProjectWindows {
    fn files(&self) -> std::sync::MutexGuard<'_, HashMap<String, WindowFile>> {
        self.files.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn pending(&self) -> std::sync::MutexGuard<'_, HashMap<String, PathBuf>> {
        self.pending.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Tant que la page n'a pas pris le projet qui lui est destiné, la fenêtre reste occupée par lui : un second
    /// double-clic pendant le démarrage ne le remplace pas (il ouvre une autre fenêtre).
    pub fn set_file(&self, label: &str, file: WindowFile) {
        let reserved = self.pending().get(label).cloned();
        let file = match reserved {
            Some(path) => WindowFile { path: Some(path), blank: false },
            None => file,
        };
        self.files().insert(label.to_string(), file);
    }

    /// État des fenêtres `labels` (fenêtre principale d'abord, puis par ordre d'ouverture).
    pub fn snapshot(&self, labels: &[String]) -> Vec<(String, WindowFile)> {
        let files = self.files();
        let mut out: Vec<(String, WindowFile)> = labels.iter().map(|l| (l.clone(), files.get(l).cloned().unwrap_or_default())).collect();
        out.sort_by_key(|(l, _)| (l != MAIN, l.trim_start_matches("projet-").parse::<usize>().unwrap_or(0)));
        out
    }

    /// Garde le projet pour la fenêtre `label`, la note comme occupée par lui (un second double-clic rapide sur le
    /// même fichier ramène cette fenêtre) et le rend lisible et enregistrable, comme `pick_open_path` (la page ne
    /// réécrit de toute façon qu'un `.ampliplan` au format actuel : un ancien fichier passe par « Enregistrer sous »).
    pub fn offer(&self, label: &str, path: PathBuf, granted: &Granted, readable: &Readable) {
        readable.grant(path.clone());
        if allowed_ext(&path).is_some() {
            granted.grant(path.clone());
        }
        self.set_file(label, WindowFile { path: Some(path.clone()), blank: false });
        self.pending().insert(label.to_string(), path);
    }

    pub fn take(&self, label: &str) -> Option<PathBuf> {
        self.pending().remove(label)
    }

    /// Fenêtre fermée : on l'oublie.
    pub fn forget(&self, label: &str) {
        self.files().remove(label);
        self.pending().remove(label);
    }

    fn new_label(&self) -> String {
        format!("projet-{}", self.next.fetch_add(1, Ordering::SeqCst) + 1)
    }
}

fn focus<R: Runtime>(app: &AppHandle<R>, label: &str) {
    if let Some(w) = app.get_webview_window(label) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Nouvelle fenêtre, réglée comme la fenêtre principale (taille, titre).
fn new_window<R: Runtime>(app: &AppHandle<R>, label: &str) -> tauri::Result<()> {
    let mut cfg = app.config().app.windows.iter().find(|w| w.label == MAIN).cloned().unwrap_or_default();
    cfg.label = label.to_string();
    tauri::WebviewWindowBuilder::from_config(app, &cfg)?.build()?;
    Ok(())
}

/// Projet double-cliqué dans le système, application déjà ouverte (ou macOS au lancement).
pub fn open_project<R: Runtime>(app: &AppHandle<R>, path: PathBuf) {
    let windows = app.state::<ProjectWindows>();
    let labels: Vec<String> = app.webview_windows().keys().cloned().collect();
    let target = choose(&windows.snapshot(&labels), &path);
    let label = match &target {
        Target::Focus(label) => return focus(app, label),
        Target::Reuse(label) => label.clone(),
        Target::New => windows.new_label(),
    };
    windows.offer(&label, path, &app.state::<Granted>(), &app.state::<Readable>());
    if target == Target::New {
        // La page de la nouvelle fenêtre prend son projet au démarrage (take_launch_file)
        if new_window(app, &label).is_err() {
            windows.forget(&label);
        }
    } else {
        let _ = app.emit_to(label.as_str(), "launch-file", ());
        focus(app, &label);
    }
}

/// Projet destiné à cette fenêtre (double-clic), une seule fois ; `None` s'il n'y en a pas.
#[tauri::command]
pub fn take_launch_file(window: tauri::Window, windows: tauri::State<'_, ProjectWindows>) -> Result<Option<String>, String> {
    match windows.take(window.label()) {
        None => Ok(None),
        Some(p) => p
            .into_os_string()
            .into_string()
            .map(Some)
            .map_err(|_| "Chemin de fichier non représentable en UTF-8.".to_string()),
    }
}

/// La page signale son fichier (`None` : aucun, ou projet du navigateur) et si elle n'a encore rien chargé ni modifié.
#[tauri::command]
pub fn set_window_file(window: tauri::Window, windows: tauri::State<'_, ProjectWindows>, path: Option<String>, blank: bool) {
    windows.set_file(window.label(), WindowFile { path: path.map(PathBuf::from), blank });
}

/// Boîte « Ouvrir » : le projet choisi est-il déjà ouvert dans une AUTRE fenêtre ? Si oui, elle revient au premier
/// plan (`true`) et la page n'ouvre rien.
#[tauri::command]
pub fn focus_project_window(app: AppHandle, window: tauri::Window, windows: tauri::State<'_, ProjectWindows>, path: String) -> bool {
    let labels: Vec<String> = app.webview_windows().keys().filter(|l| l.as_str() != window.label()).cloned().collect();
    match choose(&windows.snapshot(&labels), Path::new(&path)) {
        Target::Focus(label) => {
            focus(&app, &label);
            true
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn arguments_and_extensions() {
        let dir = std::env::temp_dir().join(format!("ampliplan-launch-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let project = dir.join("Maison.AMPLIPLAN");
        let old = dir.join("ancien.voltaplan");
        let other = dir.join("notes.txt");
        for p in [&project, &old, &other] {
            fs::write(p, b"x").unwrap();
        }
        let s = |p: &Path| p.to_string_lossy().into_owned();

        // Le programme lui-même est ignoré, puis le premier fichier de projet existant
        assert_eq!(from_args(vec![s(&project)]), None);
        assert_eq!(from_args(vec!["ampliplan".into(), s(&other), s(&project)]), Some(project.clone()));
        assert_eq!(from_args(vec!["ampliplan".into(), s(&old)]), Some(old.clone()));
        // Fichier absent, autre extension, option : rien
        assert_eq!(from_args(vec!["ampliplan".into(), s(&dir.join("absent.ampliplan")), "--flag".into(), s(&other)]), None);

        // Rendu lisible et enregistrable (comme pick_open_path) ; remis une seule fois, à sa fenêtre seulement
        let (w, granted, readable) = (ProjectWindows::default(), Granted::default(), Readable::default());
        w.offer("projet-1", project.clone(), &granted, &readable);
        assert!(readable.contains(&project) && granted.contains(&project));
        assert_eq!(w.take(MAIN), None);
        assert_eq!(w.take("projet-1"), Some(project.clone()));
        assert_eq!(w.take("projet-1"), None);
        w.offer(MAIN, old.clone(), &granted, &readable);
        assert!(readable.contains(&old) && granted.contains(&old));

        // Démarrage : la page se dit vide avant d'avoir pris son projet ; un second double-clic ne le remplace pas
        w.set_file(MAIN, WindowFile::default());
        let labels = vec![MAIN.to_string()];
        assert_eq!(choose(&w.snapshot(&labels), &project), Target::New);
        assert_eq!(choose(&w.snapshot(&labels), &old), Target::Focus(MAIN.into()));
        assert_eq!(w.take(MAIN), Some(old.clone()));
        w.set_file(MAIN, WindowFile::default());
        assert_eq!(choose(&w.snapshot(&labels), &project), Target::Reuse(MAIN.into()), "projet pris puis abandonné : fenêtre libre");

        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn window_choice() {
        let busy = |p: &str| WindowFile { path: Some(PathBuf::from(p)), blank: false };
        let browser = WindowFile { path: None, blank: false };
        let a = Path::new("/projets/a.ampliplan");

        // Une seule fenêtre, qui démarre : elle ouvre le projet (lancement sur macOS)
        assert_eq!(choose(&[(MAIN.into(), WindowFile::default())], a), Target::Reuse(MAIN.into()));
        // Projet déjà ouvert : sa fenêtre revient
        let ws = vec![(MAIN.into(), busy("/projets/b.ampliplan")), ("projet-1".into(), busy("/projets/a.ampliplan"))];
        assert_eq!(choose(&ws, a), Target::Focus("projet-1".into()));
        // Autre projet, aucune fenêtre libre (dont un projet du navigateur sans fichier) : nouvelle fenêtre
        let ws = vec![(MAIN.into(), busy("/projets/b.ampliplan")), ("projet-1".into(), browser)];
        assert_eq!(choose(&ws, a), Target::New);
        // Une fenêtre encore vide : réutilisée
        let ws = vec![(MAIN.into(), busy("/projets/b.ampliplan")), ("projet-2".into(), WindowFile::default())];
        assert_eq!(choose(&ws, a), Target::Reuse("projet-2".into()));
    }

    #[test]
    fn snapshot_order_and_forget() {
        let w = ProjectWindows::default();
        w.set_file("projet-1", WindowFile { path: None, blank: false });
        let labels = vec!["projet-10".to_string(), "projet-1".to_string(), MAIN.to_string()];
        let order: Vec<String> = w.snapshot(&labels).into_iter().map(|(l, _)| l).collect();
        assert_eq!(order, vec![MAIN, "projet-1", "projet-10"]);
        assert!(!w.snapshot(&labels)[1].1.blank);
        w.forget("projet-1");
        assert_eq!(w.snapshot(&labels)[1].1, WindowFile::default());
        assert_eq!(w.new_label(), "projet-1");
        assert_eq!(w.new_label(), "projet-2");
    }

    #[test]
    #[cfg(windows)]
    fn same_file_windows() {
        assert!(same_file(Path::new("C:\\Projets\\A.ampliplan"), Path::new("c:/projets/a.AMPLIPLAN")));
        assert!(!same_file(Path::new("C:\\Projets\\a.ampliplan"), Path::new("C:\\Projets\\b.ampliplan")));
    }
}
