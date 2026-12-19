//! Compiles the vendored Airwindows effects (vendor/airwindows, MIT) and Signalsmith effects
//! (vendor/signalsmith, MIT), and their C shims, into the engine; `src/fx/airwindows.rs` and
//! `src/fx/signalsmith.rs` wrap them.

use std::path::Path;

fn main() {
    let root = Path::new("vendor/airwindows");
    let effects: Vec<_> = std::fs::read_dir(root.join("effects"))
        .expect("vendor/airwindows/effects")
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "cpp"))
        .collect();
    let mut build = cc::Build::new();
    build
        .cpp(true)
        .std("c++17")
        .include(root)
        .define("_USE_MATH_DEFINES", None)
        .define("NDEBUG", None)
        .opt_level(3)
        .warnings(false)
        .file(root.join("airwin_consolidated_base.cpp"))
        .file(root.join("shim.cpp"))
        .files(&effects);
    if build.get_compiler().is_like_msvc() {
        build.flag("/bigobj");
    }
    build.compile("airwindows");
    println!("cargo:rerun-if-changed=vendor/airwindows");

    let root = Path::new("vendor/signalsmith");
    let mut build = cc::Build::new();
    build.cpp(true).std("c++17").include(root.join("include")).define("_USE_MATH_DEFINES", None).define("NDEBUG", None).opt_level(3).warnings(false).file(root.join("shim.cpp"));
    if build.get_compiler().is_like_msvc() {
        build.flag("/bigobj");
    }
    build.compile("signalsmith");
    println!("cargo:rerun-if-changed=vendor/signalsmith");
}
