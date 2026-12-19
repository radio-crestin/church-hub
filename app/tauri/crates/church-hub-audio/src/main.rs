//! church-hub-audio: the one process that opens sound cards (docs/audio-process.md). The server starts it on first
//! use and talks to it over stdio JSON lines; it stops when the server closes its stdin (after a while with no
//! stream open) or goes away.
//!
//!   church-hub-audio               serve requests on stdin
//!   church-hub-audio --version     print the version
//!   church-hub-audio --list-devices print the devices as JSON (the bundle smoke test)

mod engine;
mod log;
mod modules;
mod out;
mod protocol;
mod registry;
mod respond;
mod serve;

// The broadcast mix's tests check that a block never allocates.
#[cfg(test)]
#[global_allocator]
static ALLOCATOR: assert_no_alloc::AllocDisabler = assert_no_alloc::AllocDisabler;

fn main() {
    log::install();
    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        None => serve::serve(),
        Some("--version") => println!("church-hub-audio {}", env!("CARGO_PKG_VERSION")),
        Some("--list-devices") => {
            let devices = audio_io::list_devices(false);
            println!(
                "{}",
                serde_json::to_string(&devices).expect("devices serialize")
            );
        }
        Some(other) => {
            eprintln!(
                "church-hub-audio: unknown argument {other} (try --version or --list-devices)"
            );
            std::process::exit(2);
        }
    }
}
