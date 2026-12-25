//! The music player: one track at a time, on a thread that owns the sound
//! output (it is !Send on macOS).

use std::fs::File;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, RecvTimeoutError};
use std::sync::Arc;
use std::time::{Duration, Instant};

use rodio::{Decoder, OutputStream, OutputStreamBuilder, Sink, Source};
use serde::{Deserialize, Serialize};

use super::fader::{Fader, FaderControl};
use super::smooth_seek::SmoothSeek;

/// Hides the cut when a track ends early, under the next one's start.
const CUT_FADE: Duration = Duration::from_millis(30);
/// Pause and play answer at once, but not with a click.
const PAUSE_FADE: Duration = Duration::from_millis(120);
/// Play during a stop's fade brings the music back softly.
const BRING_BACK_FADE: Duration = Duration::from_millis(600);
/// The longest fade a stop may ask for.
const MAX_STOP_FADE: Duration = Duration::from_secs(60);
/// How often a pause looks whether its fade is over.
const PAUSE_LOOK: Duration = Duration::from_millis(5);
/// A fade that takes this much longer than asked has no sound output moving
/// it on (the sound card was unplugged): it counts as over.
const FADE_OVERDUE: Duration = Duration::from_millis(500);

enum AudioCommand {
    PlayFile {
        path: String,
        reply: mpsc::Sender<Result<(), String>>,
    },
    Pause,
    Resume,
    Stop {
        fade: Duration,
    },
    Seek {
        time: f64,
        reply: mpsc::Sender<Result<(), String>>,
    },
    SetVolume {
        level: f64,
    },
    SetMuted {
        muted: bool,
    },
    GetState {
        reply: mpsc::Sender<AudioState>,
    },
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct AudioState {
    pub is_playing: bool,
    /// Stopped, and fading out: the file is still the current one.
    pub is_stopping: bool,
    pub current_time: f64,
    pub duration: f64,
    pub volume: f64,
    pub is_muted: bool,
    pub current_file: Option<String>,
}

/// Handle to the audio player running on a dedicated thread.
#[derive(Clone)]
pub struct AudioPlayer {
    cmd_tx: mpsc::Sender<AudioCommand>,
}

impl AudioPlayer {
    /// Spawn a new audio player on a dedicated thread.
    /// The OutputStream (which is !Send on macOS) stays on that thread.
    pub fn new() -> Self {
        let (cmd_tx, cmd_rx) = mpsc::channel::<AudioCommand>();

        std::thread::spawn(move || match OutputStreamBuilder::open_default_stream() {
            Ok(stream) => Player::new(stream).run(cmd_rx),
            Err(e) => {
                eprintln!("[audio] Failed to open audio output: {e}");
                answer_without_output(cmd_rx, &format!("No audio output: {e}"));
            }
        });

        Self { cmd_tx }
    }

    pub fn play_file(&self, path: &str) -> Result<(), String> {
        let path = path.to_string();
        self.ask(|reply| AudioCommand::PlayFile { path, reply })
    }

    pub fn pause(&self) {
        let _ = self.cmd_tx.send(AudioCommand::Pause);
    }

    /// Goes on after a pause, or brings back what a stop is fading out.
    pub fn resume(&self) {
        let _ = self.cmd_tx.send(AudioCommand::Resume);
    }

    /// Stops, at once or after fading out for `fade_seconds`.
    pub fn stop(&self, fade_seconds: f64) {
        let fade = Duration::try_from_secs_f64(fade_seconds)
            .unwrap_or_default()
            .min(MAX_STOP_FADE);
        let _ = self.cmd_tx.send(AudioCommand::Stop { fade });
    }

    pub fn seek(&self, time_secs: f64) -> Result<(), String> {
        self.ask(|reply| AudioCommand::Seek {
            time: time_secs,
            reply,
        })
    }

    pub fn set_volume(&self, level: f64) {
        let _ = self.cmd_tx.send(AudioCommand::SetVolume { level });
    }

    pub fn set_muted(&self, muted: bool) {
        let _ = self.cmd_tx.send(AudioCommand::SetMuted { muted });
    }

    pub fn get_state(&self) -> AudioState {
        let (reply, answer) = mpsc::channel();
        if self.cmd_tx.send(AudioCommand::GetState { reply }).is_err() {
            return default_state();
        }
        answer
            .recv_timeout(Duration::from_secs(2))
            .unwrap_or_else(|_| default_state())
    }

    fn ask(
        &self,
        command: impl FnOnce(mpsc::Sender<Result<(), String>>) -> AudioCommand,
    ) -> Result<(), String> {
        let (reply, answer) = mpsc::channel();
        self.cmd_tx
            .send(command(reply))
            .map_err(|_| "Audio thread not running".to_string())?;
        answer
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| "Audio thread timeout".to_string())?
    }
}

fn default_state() -> AudioState {
    AudioState {
        is_playing: false,
        is_stopping: false,
        current_time: 0.0,
        duration: 0.0,
        volume: 50.0,
        is_muted: false,
        current_file: None,
    }
}

/// Answers the commands of a computer with no sound output, so none blocks.
fn answer_without_output(commands: mpsc::Receiver<AudioCommand>, error: &str) {
    for command in commands {
        match command {
            AudioCommand::PlayFile { reply, .. } | AudioCommand::Seek { reply, .. } => {
                let _ = reply.send(Err(error.to_string()));
            }
            AudioCommand::GetState { reply } => {
                let _ = reply.send(default_state());
            }
            _ => {}
        }
    }
}

/// A track's fade to silence, over at the latest by `overdue`.
#[derive(Clone, Copy, PartialEq)]
enum Fading {
    ToPause { overdue: Instant },
    ToStop { overdue: Instant },
}

struct Track {
    sink: Sink,
    fader: Arc<FaderControl>,
    /// Told to its SmoothSeek: nothing plays, so a seek jumps at once.
    paused: Arc<AtomicBool>,
    fading: Option<Fading>,
    file: String,
    duration: f64,
}

impl Track {
    fn load(stream: &OutputStream, path: String, volume: f32) -> Result<Self, String> {
        let file = File::open(&path).map_err(|e| format!("Failed to open file: {e}"))?;
        // From the file itself, so the decoder knows its length and can seek back
        let source =
            Decoder::try_from(file).map_err(|e| format!("Failed to decode audio: {e}"))?;
        let duration = source
            .total_duration()
            .map(|d| d.as_secs_f64())
            .unwrap_or(0.0);
        let fader = FaderControl::new(volume);
        let paused = Arc::new(AtomicBool::new(false));
        // The fader does the volume, softly: the sink's own steps.
        let sink = Sink::connect_new(stream.mixer());
        sink.append(Fader::new(
            SmoothSeek::new(source, paused.clone()),
            fader.clone(),
        ));
        Ok(Self {
            sink,
            fader,
            paused,
            fading: None,
            file: path,
            duration,
        })
    }

    fn is_audible(&self) -> bool {
        !self.sink.is_paused() && !self.sink.empty()
    }

    fn pause(&mut self) {
        if self.fading.is_some() || self.sink.is_paused() {
            return;
        }
        self.fader.fade_out(PAUSE_FADE);
        self.fading = Some(Fading::ToPause {
            overdue: Instant::now() + PAUSE_FADE + FADE_OVERDUE,
        });
    }

    fn resume(&mut self) {
        let fade = match self.fading.take() {
            Some(Fading::ToStop { .. }) => BRING_BACK_FADE,
            _ => PAUSE_FADE,
        };
        self.fader.fade_in(fade);
        self.paused.store(false, Ordering::SeqCst);
        self.sink.play();
    }

    fn start_stopping(&mut self, fade: Duration) {
        self.fader.fade_out_and_end(fade);
        self.fading = Some(Fading::ToStop {
            overdue: Instant::now() + fade + FADE_OVERDUE,
        });
    }

    /// Ends it now, with no click; the end of its sound plays on by itself.
    fn cut(self) {
        if self.is_audible() {
            self.fader.fade_out_and_end(CUT_FADE);
            self.sink.detach();
        }
    }
}

struct Player {
    stream: OutputStream,
    track: Option<Track>,
    volume: f32,
    is_muted: bool,
}

impl Player {
    fn new(mut stream: OutputStream) -> Self {
        stream.log_on_drop(false);
        Self {
            stream,
            track: None,
            volume: 0.5,
            is_muted: false,
        }
    }

    fn run(mut self, commands: mpsc::Receiver<AudioCommand>) {
        loop {
            let pausing = matches!(
                self.track.as_ref().and_then(|track| track.fading),
                Some(Fading::ToPause { .. })
            );
            let command = if pausing {
                commands.recv_timeout(PAUSE_LOOK)
            } else {
                commands.recv().map_err(|_| RecvTimeoutError::Disconnected)
            };
            self.end_fade();
            match command {
                Ok(command) => self.handle(command),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
    }

    /// What a fade led to, once it is over: the pause, or no track any more.
    fn end_fade(&mut self) {
        let Some(track) = &mut self.track else { return };
        let now = Instant::now();
        match track.fading {
            Some(Fading::ToPause { overdue })
                if track.fader.has_faded_out() || now >= overdue =>
            {
                track.sink.pause();
                track.paused.store(true, Ordering::SeqCst);
                track.fading = None;
            }
            Some(Fading::ToStop { overdue }) if track.sink.empty() || now >= overdue => {
                self.track = None;
            }
            _ => {}
        }
    }

    fn handle(&mut self, command: AudioCommand) {
        match command {
            AudioCommand::PlayFile { path, reply } => {
                let _ = reply.send(self.play(path));
            }
            AudioCommand::Pause => {
                if let Some(track) = &mut self.track {
                    track.pause();
                }
            }
            AudioCommand::Resume => {
                if let Some(track) = &mut self.track {
                    track.resume();
                }
            }
            AudioCommand::Stop { fade } => self.stop(fade),
            AudioCommand::Seek { time, reply } => {
                let _ = reply.send(self.seek(time));
            }
            AudioCommand::SetVolume { level } => {
                self.volume = (level / 100.0).clamp(0.0, 1.0) as f32;
                self.apply_volume();
            }
            AudioCommand::SetMuted { muted } => {
                self.is_muted = muted;
                self.apply_volume();
            }
            AudioCommand::GetState { reply } => {
                let _ = reply.send(self.state());
            }
        }
    }

    fn heard_volume(&self) -> f32 {
        if self.is_muted {
            0.0
        } else {
            self.volume
        }
    }

    fn apply_volume(&self) {
        if let Some(track) = &self.track {
            track.fader.set_volume(self.heard_volume());
        }
    }

    fn play(&mut self, path: String) -> Result<(), String> {
        let track = Track::load(&self.stream, path, self.heard_volume())?;
        if let Some(before) = self.track.replace(track) {
            before.cut();
        }
        Ok(())
    }

    /// Fades the music out, then stops. Nothing to be heard, or no fade asked
    /// for (a second stop, during the fade): at once.
    fn stop(&mut self, fade: Duration) {
        let silent = self.heard_volume() == 0.0;
        match &mut self.track {
            Some(track) if track.is_audible() && !silent && !fade.is_zero() => {
                track.start_stopping(fade)
            }
            _ => {
                if let Some(track) = self.track.take() {
                    track.cut();
                }
            }
        }
    }

    fn seek(&self, time: f64) -> Result<(), String> {
        let Some(track) = &self.track else {
            return Ok(());
        };
        let to = Duration::try_from_secs_f64(time).map_err(|e| format!("Seek failed: {e}"))?;
        track
            .sink
            .try_seek(to)
            .map_err(|e| format!("Seek failed: {e}"))
    }

    fn state(&self) -> AudioState {
        let track = self.track.as_ref();
        AudioState {
            is_playing: track.is_some_and(|t| t.is_audible() && t.fading.is_none()),
            is_stopping: track.is_some_and(|t| matches!(t.fading, Some(Fading::ToStop { .. }))),
            current_time: track.map_or(0.0, |t| t.sink.get_pos().as_secs_f64()),
            duration: track.map_or(0.0, |t| t.duration),
            volume: f64::from(self.volume * 100.0),
            is_muted: self.is_muted,
            current_file: track.map(|t| t.file.clone()),
        }
    }
}
