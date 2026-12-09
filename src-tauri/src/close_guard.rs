// Avertissement à la fermeture de la fenêtre quand des modifications ne sont pas enregistrées (écart O10,
// docs/desktop-tauri.md). La page tient Rust au courant (`set_close_warning`) : texte traduit quand le projet est
// modifié, `None` sinon. Une fenêtre par projet (src/launch_file.rs) : un avertissement par fenêtre. La fermeture est interceptée ici, côté Rust : l'essai réel du 2026-11-25 a montré que
// l'interception côté page (onCloseRequested + window.confirm) laissait la fenêtre se fermer sans rien demander.

use std::collections::{HashMap, HashSet};
use std::sync::Mutex;

use tauri::{Manager, Runtime, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

/// Texte de l'avertissement, dans la langue de la page.
#[derive(Clone, Debug, PartialEq)]
pub struct CloseWarning {
    pub title: String,
    pub message: String,
    pub close: String,
    pub cancel: String,
}

/// Par étiquette de fenêtre.
#[derive(Default)]
pub struct CloseGuard {
    warning: Mutex<HashMap<String, CloseWarning>>,
    /// Boîte déjà affichée pour cette fenêtre : un second clic sur la croix n'en ouvre pas une autre.
    asking: Mutex<HashSet<String>>,
}

impl CloseGuard {
    pub fn set(&self, window: &str, warning: Option<CloseWarning>) {
        let mut map = self.warning.lock().unwrap_or_else(|e| e.into_inner());
        match warning {
            Some(w) => map.insert(window.to_string(), w),
            None => map.remove(window),
        };
    }

    pub fn current(&self, window: &str) -> Option<CloseWarning> {
        self.warning.lock().unwrap_or_else(|e| e.into_inner()).get(window).cloned()
    }

    /// `true` si la boîte doit être ouverte maintenant (aucune autre n'est affichée pour cette fenêtre).
    fn begin_asking(&self, window: &str) -> bool {
        self.asking.lock().unwrap_or_else(|e| e.into_inner()).insert(window.to_string())
    }

    fn end_asking(&self, window: &str) {
        self.asking.lock().unwrap_or_else(|e| e.into_inner()).remove(window);
    }

    /// Fenêtre fermée : on l'oublie.
    pub fn forget(&self, window: &str) {
        self.set(window, None);
        self.end_asking(window);
    }
}

/// `message` absent : rien à enregistrer, la fenêtre se ferme sans question.
#[tauri::command]
pub fn set_close_warning(
    window: tauri::Window,
    guard: tauri::State<'_, CloseGuard>,
    message: Option<String>,
    title: String,
    close: String,
    cancel: String,
) {
    guard.set(window.label(), message.map(|message| CloseWarning { title, message, close, cancel }));
}

/// Fermeture demandée (croix, Alt+F4, barre des tâches) : si le projet est modifié, la fermeture est suspendue et
/// une boîte du système demande confirmation ; la fenêtre n'est détruite que sur « Fermer ».
pub fn on_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    let WindowEvent::CloseRequested { api, .. } = event else {
        return;
    };
    let guard = window.state::<CloseGuard>();
    let Some(w) = guard.current(window.label()) else {
        return;
    };
    api.prevent_close();
    if !guard.begin_asking(window.label()) {
        return;
    }
    let builder = window
        .dialog()
        .message(w.message)
        .title(w.title)
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(w.close, w.cancel));
    #[cfg(any(windows, target_os = "macos"))]
    let builder = builder.parent(window);
    let win = window.clone();
    builder.show(move |close| {
        win.state::<CloseGuard>().end_asking(win.label());
        if close {
            let _ = win.destroy();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn warning() -> CloseWarning {
        CloseWarning {
            title: "Ampliplan".into(),
            message: "Fermer quand même ?".into(),
            close: "Fermer".into(),
            cancel: "Annuler".into(),
        }
    }

    #[test]
    fn warning_follows_page_state() {
        let g = CloseGuard::default();
        assert_eq!(g.current("main"), None, "projet non modifié au départ : fermeture libre");
        g.set("main", Some(warning()));
        assert_eq!(g.current("main"), Some(warning()));
        assert_eq!(g.current("projet-1"), None, "une fenêtre par projet : l'autre fenêtre se ferme librement");
        g.set("main", None);
        assert_eq!(g.current("main"), None, "après enregistrement : fermeture libre");
        g.set("projet-1", Some(warning()));
        g.forget("projet-1");
        assert_eq!(g.current("projet-1"), None, "fenêtre fermée : oubliée");
    }

    #[test]
    fn only_one_dialog_at_a_time() {
        let g = CloseGuard::default();
        assert!(g.begin_asking("main"));
        assert!(!g.begin_asking("main"), "second clic sur la croix : pas de seconde boîte");
        assert!(g.begin_asking("projet-1"), "autre fenêtre : sa propre boîte");
        g.end_asking("main");
        assert!(g.begin_asking("main"), "après « Annuler », une nouvelle fermeture redemande");
    }
}
