//! Test plugins for the plugin host's tests, built from `test-plugins/` with cargo on first use.
//! `mod support;` in a test file, then `support::clap_gain()` or `support::vst3_gain()`.

#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;

/// Church Hub Test Gain (CLAP)'s id, and the parameter ids both test plugins share (see test-plugins/).
pub const CLAP_GAIN_ID: &str = "com.church-hub.test.gain";
pub const GAIN: u32 = 0;
pub const MODE: u32 = 1;
pub const LATENCY: u32 = 2;
pub const CRASH: u32 = 3;
/// Church Hub Test Gain (VST3)'s processor class id, and its program parameter (Default, Quiet, Loud).
pub const VST3_GAIN_ID: &str = "434855425653543350524F4345535352";
pub const PROGRAM: u32 = 4;

/// The `.clap` of Church Hub Test Gain (CLAP): a bundle on macOS, the library itself elsewhere.
pub fn clap_gain() -> PathBuf {
    static PATH: OnceLock<PathBuf> = OnceLock::new();
    PATH.get_or_init(|| {
        let library = build("clap-gain", "clap_gain");
        package_clap(&library, "Church Hub Test Gain")
    })
    .clone()
}

/// The `.vst3` bundle of Church Hub Test Gain (VST3).
pub fn vst3_gain() -> PathBuf {
    static PATH: OnceLock<PathBuf> = OnceLock::new();
    PATH.get_or_init(|| {
        let library = build("vst3-gain", "vst3_gain");
        package_vst3(&library, "Church Hub Test Gain")
    })
    .clone()
}

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap().to_path_buf()
}

/// Where test plugins are built: apart from the tests' own target, which cargo may hold.
fn target() -> PathBuf {
    let base = std::env::var_os("CARGO_TARGET_DIR").map(PathBuf::from).unwrap_or_else(|| workspace().join("target"));
    base.join("test-plugins")
}

/// Builds the cdylib `package` and returns its library file.
fn build(package: &str, lib_name: &str) -> PathBuf {
    let cargo = std::env::var("CARGO").unwrap_or_else(|_| "cargo".into());
    let status = Command::new(cargo)
        .args(["build", "--quiet", "--package", package, "--manifest-path"])
        .arg(workspace().join("Cargo.toml"))
        .env("CARGO_TARGET_DIR", target())
        .status()
        .expect("cargo runs");
    assert!(status.success(), "building the test plugin {package} failed");
    let file = format!("{}{lib_name}{}", std::env::consts::DLL_PREFIX, std::env::consts::DLL_SUFFIX);
    target().join("debug").join(file)
}

/// Puts `library` where a host expects a `.clap` named `name`.
fn package_clap(library: &Path, name: &str) -> PathBuf {
    let clap = target().join(format!("{name}.clap"));
    if cfg!(target_os = "macos") {
        let macos = clap.join("Contents").join("MacOS");
        std::fs::create_dir_all(&macos).unwrap();
        let executable = library.file_stem().unwrap().to_string_lossy().trim_start_matches("lib").to_string();
        replace(&clap.join("Contents").join("Info.plist"), info_plist(&executable, name).as_bytes());
        replace(&macos.join(&executable), &std::fs::read(library).unwrap());
    } else {
        replace(&clap, &std::fs::read(library).unwrap());
    }
    clap
}

/// Puts `library` in a `.vst3` bundle named `name`: Contents/MacOS/<name> on macOS,
/// Contents/<arch>-linux/<name>.so on Linux, Contents/<arch>-win/<name>.vst3 on Windows.
fn package_vst3(library: &Path, name: &str) -> PathBuf {
    let bundle = target().join(format!("{name}.vst3"));
    let arch = std::env::consts::ARCH;
    let (folder, file) = if cfg!(target_os = "macos") {
        ("MacOS".to_string(), name.to_string())
    } else if cfg!(windows) {
        (format!("{arch}-win"), format!("{name}.vst3"))
    } else {
        (format!("{arch}-linux"), format!("{name}.so"))
    };
    let binary = bundle.join("Contents").join(folder);
    std::fs::create_dir_all(&binary).unwrap();
    if cfg!(target_os = "macos") {
        replace(&bundle.join("Contents").join("Info.plist"), info_plist(name, name).as_bytes());
    }
    replace(&binary.join(file), &std::fs::read(library).unwrap());
    bundle
}

/// Writes `path` whole at once (a renamed temporary file), so another test process loading it
/// never sees half a file.
fn replace(path: &Path, bytes: &[u8]) {
    if std::fs::read(path).is_ok_and(|old| old == bytes) {
        return;
    }
    let temporary = path.with_extension(format!("tmp{}", std::process::id()));
    std::fs::write(&temporary, bytes).unwrap();
    std::fs::rename(&temporary, path).unwrap();
}

fn info_plist(executable: &str, name: &str) -> String {
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key>
  <string>{executable}</string>
  <key>CFBundleIdentifier</key>
  <string>com.church-hub.test.{executable}</string>
  <key>CFBundleName</key>
  <string>{name}</string>
  <key>CFBundlePackageType</key>
  <string>BNDL</string>
</dict>
</plist>
"#
    )
}
