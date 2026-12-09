//! Ouverture d'un projet par double-clic (association des extensions `.ampliplan` et `.voltaplan`, déclarée dans
//! tauri.conf.json, `bundle.fileAssociations`).
//!
//! Windows et Linux passent le chemin du fichier en argument du programme ; macOS l'envoie par un évènement
//! (`RunEvent::Opened`), au lancement ou quand l'application est déjà ouverte. Le chemin est gardé ici ; la page le
//! demande au démarrage (`take_launch_file`) et à chaque évènement `launch-file`.
//!
//! Sécurité : seuls les fichiers de projet existants sont acceptés. Ils deviennent lisibles (`read_file`) et
//! enregistrables, exactement comme un projet choisi dans la boîte « Ouvrir » (`pick_open_path`) : le double-clic
//! est un choix de l'utilisateur dans le système.

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::atomic_save::{allowed_ext, Granted, Readable};

/// Extensions associées à l'application.
pub const ASSOCIATED_EXTS: &[&str] = &["ampliplan", "voltaplan"];

/// Fichier de projet transmis par le système, pas encore ouvert par la page.
#[derive(Default)]
pub struct LaunchFile(Mutex<Option<PathBuf>>);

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

impl LaunchFile {
    /// Garde le fichier et le rend lisible et enregistrable, comme `pick_open_path` pour un projet (la page ne
    /// réécrit de toute façon qu'un `.ampliplan` au format actuel : un ancien fichier passe par « Enregistrer sous »).
    pub fn offer(&self, path: PathBuf, granted: &Granted, readable: &Readable) {
        readable.grant(path.clone());
        if allowed_ext(&path).is_some() {
            granted.grant(path.clone());
        }
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = Some(path);
    }

    pub fn take(&self) -> Option<PathBuf> {
        self.0.lock().unwrap_or_else(|e| e.into_inner()).take()
    }
}

/// Fichier transmis par le système (double-clic), une seule fois ; `None` s'il n'y en a pas.
#[tauri::command]
pub fn take_launch_file(launch: tauri::State<'_, LaunchFile>) -> Result<Option<String>, String> {
    match launch.take() {
        None => Ok(None),
        Some(p) => p
            .into_os_string()
            .into_string()
            .map(Some)
            .map_err(|_| "Chemin de fichier non représentable en UTF-8.".to_string()),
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

        // Rendu lisible et enregistrable (comme pick_open_path) ; remis une seule fois
        let (launch, granted, readable) = (LaunchFile::default(), Granted::default(), Readable::default());
        launch.offer(project.clone(), &granted, &readable);
        assert!(readable.contains(&project) && granted.contains(&project));
        assert_eq!(launch.take(), Some(project.clone()));
        assert_eq!(launch.take(), None);
        launch.offer(old.clone(), &granted, &readable);
        assert!(readable.contains(&old) && granted.contains(&old));

        fs::remove_dir_all(&dir).unwrap();
    }
}
