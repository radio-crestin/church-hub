//! The native file dialogs, opened by the shell for the page: the page gets
//! back only what the user picked (a saved path, a folder for the server),
//! and files are written here, only where the user picked. So no window
//! needs the dialog or fs plugin, and a page can never choose a path itself.

// Commands are named by their module path in generate_handler!.
pub mod pick_path;
mod request;
pub mod save_file;
pub mod save_folder;

use tauri::ipc::CapabilityBuilder;
use tauri::{Manager, Runtime};

/// The permissions of the commands above (build.rs APP_COMMANDS).
const PERMISSIONS: [&str; 3] = [
    "allow-save-file-with-dialog",
    "allow-save-files-to-folder-with-dialog",
    "allow-pick-path-with-dialog",
];

/// The song and page windows load the app from its own server, a remote
/// origin to the shell: they may open the dialogs only when on that port.
pub fn allow_from_app_server<R: Runtime>(app: &impl Manager<R>, port: u16) -> tauri::Result<()> {
    let capability = CapabilityBuilder::new("app-server-file-dialogs")
        .remote(format!("http://127.0.0.1:{port}"))
        .remote(format!("http://localhost:{port}"))
        .windows(["song-*", "page-*"]);
    app.add_capability(
        PERMISSIONS
            .into_iter()
            .fold(capability, |capability, permission| {
                capability.permission(permission)
            }),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::ipc::InvokeBody;

    /// Who may open the dialogs, as the shell's ACL decides: an empty request
    /// is let through to the command (which refuses it) or refused by the
    /// ACL first.
    fn ask(command: &str, label: &str, page: &str) -> String {
        use tauri::test::{get_ipc_response, mock_builder, INVOKE_KEY};
        use tauri::webview::InvokeRequest;
        use tauri::{WebviewUrl, WebviewWindowBuilder};

        let app = mock_builder()
            .invoke_handler(tauri::generate_handler![
                save_file::save_file_with_dialog,
                save_folder::save_files_to_folder_with_dialog,
                pick_path::pick_path_with_dialog
            ])
            .build(tauri::generate_context!(test = true))
            .expect("the app builds");
        allow_from_app_server(&app, 3001).expect("the capability is added");
        let url = page.parse().unwrap();
        let window = WebviewWindowBuilder::new(&app, label, WebviewUrl::External(url))
            .build()
            .unwrap();
        let request = InvokeRequest {
            cmd: command.into(),
            callback: tauri::ipc::CallbackFn(0),
            error: tauri::ipc::CallbackFn(1),
            url: page.parse().unwrap(),
            body: InvokeBody::default(),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.into(),
        };
        get_ipc_response(&window, request)
            .expect_err("an empty request is refused")
            .to_string()
    }

    const COMMANDS: [&str; 3] = [
        "save_file_with_dialog",
        "save_files_to_folder_with_dialog",
        "pick_path_with_dialog",
    ];

    #[test]
    fn song_and_page_windows_on_the_app_server_may_open_them() {
        for command in COMMANDS {
            for label in ["song-12", "page-songs"] {
                let refusal = ask(command, label, "http://127.0.0.1:3001/songs/12");
                assert!(refusal.contains("missing"), "{command} {label}: {refusal}");
            }
        }
    }

    #[test]
    fn other_local_servers_and_windows_may_not() {
        for command in COMMANDS {
            for (label, page) in [
                ("song-12", "http://127.0.0.1:4444/"),
                ("page-songs", "http://localhost:8080/"),
                ("display-1", "http://127.0.0.1:3001/screen/1"),
            ] {
                let refusal = ask(command, label, page);
                assert!(
                    refusal.contains("not allowed"),
                    "{command} {label} {page}: {refusal}"
                );
            }
        }
    }
}
