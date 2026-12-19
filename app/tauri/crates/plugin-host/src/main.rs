//! `church-hub-plugin-host`: the Host FX engine spawns one per hosted plug-in, found beside its
//! own executable (macOS `Contents/MacOS`, Windows and Linux next to the exe).

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(plugin_host::main(&args))
}
