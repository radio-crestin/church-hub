//! The process's log, on stderr (the server copies it into the mixing log). The level comes from
//! CHURCH_HUB_AUDIO_LOG: error, warning, info (the default), verbose, debug or trace.

use std::sync::OnceLock;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Level {
    Error,
    Warning,
    Info,
    Verbose,
    Debug,
    Trace,
}

impl Level {
    fn parse(name: &str) -> Option<Level> {
        Some(match name.trim().to_ascii_lowercase().as_str() {
            "error" => Level::Error,
            "warning" | "warn" => Level::Warning,
            "info" => Level::Info,
            "verbose" => Level::Verbose,
            "debug" => Level::Debug,
            "trace" => Level::Trace,
            _ => return None,
        })
    }

    fn name(self) -> &'static str {
        match self {
            Level::Error => "error",
            Level::Warning => "warning",
            Level::Info => "info",
            Level::Verbose => "verbose",
            Level::Debug => "debug",
            Level::Trace => "trace",
        }
    }
}

fn max_level() -> Level {
    static LEVEL: OnceLock<Level> = OnceLock::new();
    *LEVEL.get_or_init(|| {
        std::env::var("CHURCH_HUB_AUDIO_LOG")
            .ok()
            .and_then(|v| Level::parse(&v))
            .unwrap_or(Level::Info)
    })
}

/// One line on stderr, `[level] message`, when the level is on.
pub fn write(level: Level, message: std::fmt::Arguments) {
    if level <= max_level() {
        eprintln!("[{}] {}", level.name(), message);
    }
}

#[macro_export]
macro_rules! log {
    ($level:ident, $($arg:tt)*) => {
        $crate::log::write($crate::log::Level::$level, format_args!($($arg)*))
    };
}

/// audio-io logs through the `log` facade; its lines come out here like the process's own.
struct Bridge;

impl ::log::Log for Bridge {
    fn enabled(&self, metadata: &::log::Metadata) -> bool {
        level_of(metadata) <= max_level()
    }

    fn log(&self, record: &::log::Record) {
        write(
            level_of(record.metadata()),
            format_args!("{}: {}", record.target(), record.args()),
        );
    }

    fn flush(&self) {}
}

/// Linux's sound server: its library writes a line for every visit, and an error when one ends as it
/// should. What really fails, audio-io says itself.
const SOUND_SERVER: &str = "pulseaudio::";

fn level_of(line: &::log::Metadata) -> Level {
    if line.target().starts_with(SOUND_SERVER) {
        return Level::Debug;
    }
    match line.level() {
        ::log::Level::Error => Level::Error,
        ::log::Level::Warn => Level::Warning,
        ::log::Level::Info => Level::Info,
        ::log::Level::Debug => Level::Debug,
        ::log::Level::Trace => Level::Trace,
    }
}

/// Sends audio-io's log lines to stderr with the process's own.
pub fn install() {
    static BRIDGE: Bridge = Bridge;
    if ::log::set_logger(&BRIDGE).is_ok() {
        ::log::set_max_level(::log::LevelFilter::Trace);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn levels_parse_and_order() {
        assert_eq!(Level::parse("WARN"), Some(Level::Warning));
        assert_eq!(Level::parse("nope"), None);
        assert!(Level::Error < Level::Trace);
    }

    #[test]
    fn a_visit_to_the_sound_server_is_no_error() {
        let level = |target| {
            let line = ::log::Metadata::builder()
                .level(::log::Level::Error)
                .target(target)
                .build();
            level_of(&line)
        };
        assert_eq!(level("pulseaudio::client::reactor"), Level::Debug);
        assert_eq!(level("audio_io::devices"), Level::Error);
    }
}
