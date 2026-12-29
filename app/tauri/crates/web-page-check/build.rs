fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().windows_attributes(
        tauri_build::WindowsAttributes::new().window_icon_path("../../icons/icon.ico"),
    ))
    .expect("the check's build script failed");
}
