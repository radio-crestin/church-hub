//! Linux's sound server doesn't end a recording whose microphone is unplugged: it moves it to another one, which nobody
//! chose, and cpal neither forbids that nor tells. Such a stream ends here instead, as on the other systems: the server
//! says when a source is gone, on a connection of the stream's own.

use crate::stats::StreamStats;
use pulseaudio::protocol::{
    self, AuthParams, AuthReply, Command, CommandReply, GetSourceInfo, Prop, Props, ProtocolError,
    SetClientNameReply, SourceInfo, SubscriptionEventFacility, SubscriptionEventType,
    SubscriptionMask,
};
use std::error::Error;
use std::ffi::CString;
use std::io::BufReader;
use std::net::Shutdown;
use std::os::unix::net::UnixStream;
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

/// How long the server gets to answer before the stream isn't opened.
const ANSWERS_WITHIN: Duration = Duration::from_secs(5);

/// Watches one source until it is dropped.
pub(crate) struct SourceWatch(UnixStream);

impl Drop for SourceWatch {
    fn drop(&mut self) {
        // Ends the thread that reads from it. Refused only when the server is gone, and the thread with it.
        let _ = self.0.shutdown(Shutdown::Both);
    }
}

/// Marks `stats` as gone once the source `name` is. To be called before the stream is opened: from then on, a source
/// that goes is either told of here, or not there to open.
pub(crate) fn watch_source(name: &str, stats: Arc<StreamStats>) -> Result<SourceWatch, String> {
    let watched = || {
        let path = pulseaudio::socket_path_from_env().ok_or("it can't be found")?;
        watch_on(UnixStream::connect(path)?, name, stats)
    };
    watched()
        .map_err(|e: Box<dyn Error>| format!("The sound server doesn't answer for {name}: {e}"))
}

fn watch_on(
    socket: UnixStream,
    name: &str,
    stats: Arc<StreamStats>,
) -> Result<SourceWatch, Box<dyn Error>> {
    socket.set_read_timeout(Some(ANSWERS_WITHIN))?;
    let watch = SourceWatch(socket.try_clone()?);
    let mut server = BufReader::new(socket);
    let version = sign_in(&mut server)?;
    let asked = GetSourceInfo {
        index: None,
        name: Some(CString::new(name)?),
    };
    let source: SourceInfo = ask(&mut server, Command::GetSourceInfo(asked), version)?;
    let events = Command::Subscribe(SubscriptionMask::SOURCE);
    protocol::write_command_message(server.get_mut(), 0, &events, version)?;
    protocol::read_ack_message(&mut server)?;
    server.get_ref().set_read_timeout(None)?;
    std::thread::Builder::new()
        .name("source watch".into())
        .spawn(move || {
            while protocol::read_command_message(&mut server, version)
                .is_ok_and(|(_, told)| !says_gone(&told, source.index))
            {}
            // Also when the server itself went, and its streams with it.
            stats.gone.store(true, Ordering::Relaxed);
        })?;
    Ok(watch)
}

/// Returns the version of the protocol both sides speak.
fn sign_in(server: &mut BufReader<UnixStream>) -> Result<u16, ProtocolError> {
    let cookie = pulseaudio::cookie_path_from_env().and_then(|path| std::fs::read(path).ok());
    let auth = AuthParams {
        version: protocol::MAX_VERSION,
        supports_shm: false,
        supports_memfd: false,
        cookie: cookie.unwrap_or_default(),
    };
    let reply: AuthReply = ask(server, Command::Auth(auth), protocol::MAX_VERSION)?;
    let version = reply.version.min(protocol::MAX_VERSION);
    let mut props = Props::new();
    props.set(Prop::ApplicationName, c"Church Hub");
    let _: SetClientNameReply = ask(server, Command::SetClientName(props), version)?;
    Ok(version)
}

fn ask<R: CommandReply>(
    server: &mut BufReader<UnixStream>,
    command: Command,
    version: u16,
) -> Result<R, ProtocolError> {
    protocol::write_command_message(server.get_mut(), 0, &command, version)?;
    Ok(protocol::read_reply_message(server, version)?.1)
}

fn says_gone(told: &Command, index: u32) -> bool {
    matches!(told, Command::SubscribeEvent(event)
        if event.event_facility == SubscriptionEventFacility::Source
            && event.event_type == SubscriptionEventType::Removed
            && event.index == Some(index))
}

#[cfg(test)]
mod tests {
    use super::*;
    use pulseaudio::protocol::SubscriptionEvent;

    const VERSION: u16 = protocol::MAX_VERSION;

    /// A sound server with the source "pulpit", number 7, signed in to and watched.
    fn watched(stats: &Arc<StreamStats>) -> (SourceWatch, UnixStream) {
        let (ours, theirs) = UnixStream::pair().unwrap();
        let server = std::thread::spawn(move || {
            let mut client = BufReader::new(theirs);
            loop {
                let (seq, command) = protocol::read_command_message(&mut client, VERSION).unwrap();
                let to = client.get_mut();
                match command {
                    Command::Auth(_) => {
                        let reply = AuthReply {
                            version: VERSION,
                            ..Default::default()
                        };
                        protocol::write_reply_message(to, seq, &reply, VERSION)
                    }
                    Command::SetClientName(_) => {
                        let reply = SetClientNameReply { client_id: 1 };
                        protocol::write_reply_message(to, seq, &reply, VERSION)
                    }
                    Command::GetSourceInfo(asked) => {
                        assert_eq!(asked.name.as_deref(), Some(c"pulpit"));
                        let reply = SourceInfo {
                            index: 7,
                            name: c"pulpit".into(),
                            ..Default::default()
                        };
                        protocol::write_reply_message(to, seq, &reply, VERSION)
                    }
                    Command::Subscribe(_) => {
                        protocol::write_ack_message(to, seq).unwrap();
                        return client.into_inner();
                    }
                    other => panic!("unexpected {other:?}"),
                }
                .unwrap();
            }
        });
        let watch = watch_on(ours, "pulpit", stats.clone()).unwrap();
        (watch, server.join().unwrap())
    }

    fn removed(server: &mut UnixStream, index: u32) {
        let event = Command::SubscribeEvent(SubscriptionEvent {
            event_facility: SubscriptionEventFacility::Source,
            event_type: SubscriptionEventType::Removed,
            index: Some(index),
        });
        protocol::write_command_message(server, 0, &event, VERSION).unwrap();
    }

    fn is_gone(stats: &StreamStats, within: Duration) -> bool {
        let until = std::time::Instant::now() + within;
        while std::time::Instant::now() < until {
            if stats.gone.load(Ordering::Relaxed) {
                return true;
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        false
    }

    #[test]
    fn a_recording_ends_when_its_own_microphone_goes_and_not_with_another() {
        let stats = Arc::new(StreamStats::new());
        let (_watch, mut server) = watched(&stats);
        removed(&mut server, 8);
        assert!(!is_gone(&stats, Duration::from_millis(200)), "another went");
        removed(&mut server, 7);
        assert!(is_gone(&stats, Duration::from_secs(10)), "its own went");
    }

    #[test]
    fn a_watch_that_is_dropped_lets_the_server_go() {
        let stats = Arc::new(StreamStats::new());
        let (watch, mut server) = watched(&stats);
        drop(watch);
        server
            .set_read_timeout(Some(Duration::from_secs(10)))
            .unwrap();
        let left = std::io::Read::read(&mut server, &mut [0]);
        assert_eq!(left.unwrap(), 0, "the connection is closed");
    }
}
