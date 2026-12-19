//! `church-hub-plugin-host scan <bundle>`, as the engine runs it: out of process, JSON on stdout.

mod support;

use plugin_protocol::protocol::{Format, ScanOutput, SCAN};
use std::process::Command;

fn scan(bundle: &std::path::Path) -> std::process::Output {
    Command::new(env!("CARGO_BIN_EXE_church-hub-plugin-host")).arg(SCAN).arg(bundle).output().expect("the plugin host runs")
}

#[test]
fn prints_the_plugins_of_each_format_as_json() {
    for (bundle, format) in [(support::clap_gain(), Format::Clap), (support::vst3_gain(), Format::Vst3)] {
        let output = scan(&bundle);
        assert!(output.status.success(), "{}", String::from_utf8_lossy(&output.stderr));
        let printed: ScanOutput = serde_json::from_slice(&output.stdout).unwrap();
        assert_eq!(printed.plugins.len(), 1);
        assert_eq!(printed.plugins[0].format, format);
        assert_eq!(printed.plugins[0].path, bundle.to_string_lossy());
    }
}

#[test]
fn a_file_that_isnt_a_plugin_fails_with_the_reason_on_stderr() {
    let dir = std::env::temp_dir().join(format!("church-hub-plugin-host-scan-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let broken = dir.join("Broken.clap");
    std::fs::write(&broken, b"not a plugin").unwrap();
    let output = scan(&broken);
    let _ = std::fs::remove_dir_all(&dir);
    assert_eq!(output.status.code(), Some(1));
    assert!(output.stdout.is_empty());
    assert!(!output.stderr.is_empty());
}
