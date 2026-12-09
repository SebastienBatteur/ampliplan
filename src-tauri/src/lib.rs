// Enregistrement atomique (boîte « Enregistrer » côté Rust, écriture par morceaux dans un fichier temporaire,
// vérification, renommage) : voir src/atomic_save.rs et docs/desktop-tauri.md, section 13.
mod atomic_save;
// Avertissement à la fermeture quand le projet n'est pas enregistré (écart O10) : src/close_guard.rs.
mod close_guard;
// Ouverture d'un projet par double-clic (extensions associées à l'installation) : src/launch_file.rs.
mod launch_file;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(atomic_save::Granted::default())
        .manage(atomic_save::Uploads::default())
        .manage(atomic_save::Readable::default())
        .manage(close_guard::CloseGuard::default())
        .manage(launch_file::LaunchFile::default())
        .setup(|app| {
            // Windows, Linux : fichier double-cliqué passé en argument
            if let Some(path) = launch_file::from_args(std::env::args()) {
                app.state::<launch_file::LaunchFile>().offer(
                    path,
                    &app.state::<atomic_save::Granted>(),
                    &app.state::<atomic_save::Readable>(),
                );
            }
            Ok(())
        })
        .on_window_event(close_guard::on_window_event)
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
            launch_file::take_launch_file
        ])
        .build(tauri::generate_context!())
        .expect("erreur au démarrage d’Ampliplan")
        .run(|_app, _event| {
            // macOS : fichier double-cliqué envoyé par le système (au lancement ou application déjà ouverte)
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Opened { urls } = _event {
                use tauri::Emitter;
                let path = urls.iter().filter_map(|u| u.to_file_path().ok()).find_map(|p| launch_file::project_path(&p));
                if let Some(path) = path {
                    _app.state::<launch_file::LaunchFile>().offer(
                        path,
                        &_app.state::<atomic_save::Granted>(),
                        &_app.state::<atomic_save::Readable>(),
                    );
                    let _ = _app.emit("launch-file", ());
                }
            }
        });
}
