//! What a person does on the preview, done to the page: as if by hand on the
//! projector's computer, but never through its pointer or keyboard, so nothing
//! lands in another program or in what the operator is typing.

use super::messages::Input;
use super::system;
use tauri::Webview;

pub fn send(webview: &Webview, input: Input) -> Result<(), String> {
    system::send_input(webview, input).map_err(|e| e.to_string())
}
