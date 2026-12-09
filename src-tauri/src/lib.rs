// Enregistrement atomique (boîte « Enregistrer » côté Rust, écriture par morceaux dans un fichier temporaire,
// vérification, renommage) : voir src/atomic_save.rs et docs/desktop-tauri.md, section 13.
mod atomic_save;
// Avertissement à la fermeture quand le projet n'est pas enregistré (écart O10) : src/close_guard.rs.
mod close_guard;
// Ouverture d'un projet par double-clic (extensions associées à l'installation), une fenêtre par projet :
// src/launch_file.rs.
mod launch_file;

use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Une seule instance (à déclarer en premier) : relancée par un double-clic sur un projet, elle s'arrête et
    // transmet ses arguments à l'instance ouverte, qui ramène la fenêtre de ce projet ou l'ouvre dans une fenêtre
    // vide ou nouvelle (src/launch_file.rs, open_project). Lancée sans projet : la première fenêtre revient.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
        match launch_file::from_args(argv) {
            Some(path) => launch_file::open_project(app, path),
            None => {
                if let Some(w) = app.webview_windows().values().next() {
                    let _ = w.unminimize();
                    let _ = w.show();
                    let _ = w.set_focus();
                }
            }
        }
    }));
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(atomic_save::Granted::default())
        .manage(atomic_save::Uploads::default())
        .manage(atomic_save::Readable::default())
        .manage(close_guard::CloseGuard::default())
        .manage(launch_file::ProjectWindows::default())
        .setup(|app| {
            // Windows, Linux : fichier double-cliqué passé en argument, pour la première fenêtre
            if let Some(path) = launch_file::from_args(std::env::args()) {
                app.state::<launch_file::ProjectWindows>().offer(
                    launch_file::MAIN,
                    path,
                    &app.state::<atomic_save::Granted>(),
                    &app.state::<atomic_save::Readable>(),
                );
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            close_guard::on_window_event(window, event);
            if let WindowEvent::Destroyed = event {
                window.state::<close_guard::CloseGuard>().forget(window.label());
                window.state::<launch_file::ProjectWindows>().forget(window.label());
            }
        })
        .invoke_handler(tauri::generate_handler![
            atomic_save::pick_save_path,
            atomic_save::save_begin,
            atomic_save::save_chunk,
            atomic_save::save_commit,
            atomic_save::save_abort,
            atomic_save::file_state,
            atomic_save::pick_open_path,
            atomic_save::read_file,
            close_guard::set_close_warning,
            launch_file::take_launch_file,
            launch_file::set_window_file,
            launch_file::focus_project_window
        ])
        .build(tauri::generate_context!())
        .expect("erreur au démarrage d’Ampliplan")
        .run(|_app, _event| {
            // macOS : fichiers double-cliqués envoyés par le système (au lancement ou application déjà ouverte)
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                for path in urls.iter().filter_map(|u| u.to_file_path().ok()).filter_map(|p| launch_file::project_path(&p)) {
                    launch_file::open_project(_app, path);
                }
            }
        });
}
