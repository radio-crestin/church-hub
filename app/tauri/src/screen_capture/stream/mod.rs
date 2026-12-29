//! The share for the browser screens: H.264 over one websocket to the
//! sidecar, which relays it untouched to every viewer. Encoding runs only
//! while someone watches, at the largest size a viewer shows (never above
//! the source), and always on the newest frame: a slow moment skips frames,
//! it never queues them. Viewers without WebCodecs get JPEG (MJPEG), and so
//! does every viewer where there is no H.264 encoder (Linux).

// The H.264 bitstream helpers, for the platforms that encode it.
#[cfg(any(target_os = "macos", windows, test))]
mod avc;
mod bitrate;
pub mod h264;
mod ingest_socket;
pub mod jpeg;
mod messages;
pub mod scale;

use super::frame::Frame;
use super::frame_hub::FrameHub;
use super::log::{log, Level};
use bitrate::{target_bitrate, Bitrate};
use h264::{new_encoder, EncoderSettings, VideoEncoder, ENCODER_LIMITS};
use ingest_socket::IngestSocket;
use messages::Control;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

/// Above about 1080p, the encoded rate is capped (H.264 level 5.1).
const LARGE_PICTURE: u32 = 2_200_000;
const LARGE_PICTURE_FPS: u32 = 30;
const MJPEG_INTERVAL: Duration = Duration::from_millis(100);
/// A still source sends its last frame again this often, so the sidecar
/// knows the share is alive and late viewers get a picture.
const REPEAT_AFTER: Duration = Duration::from_secs(1);
const PING_AFTER: Duration = Duration::from_secs(2);
const IDLE_WAIT: Duration = Duration::from_millis(250);
const RECONNECT_AFTER: Duration = Duration::from_millis(500);
/// H.264 failures in a row (no encoder, or encodes failing) after which the
/// share goes on as MJPEG only.
const MAX_VIDEO_FAILURES: u32 = 3;

/// Where a stream goes on the sidecar: the share's ingest, or a web page's.
pub struct Ingest {
    pub path: String,
    /// The token the sidecar handed out for it.
    pub token: String,
}

pub struct StreamPublisher {
    stop: Arc<AtomicBool>,
    handle: Option<JoinHandle<()>>,
}

impl StreamPublisher {
    pub fn start(
        hub: Arc<FrameHub>,
        server_port: u16,
        ingest: Ingest,
        fps: u32,
    ) -> Result<StreamPublisher, String> {
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = stop.clone();
        let handle = std::thread::Builder::new()
            .name("screen-share-stream".into())
            .spawn(move || run(&hub, server_port, &ingest, fps, &thread_stop))
            .map_err(|e| format!("spawn stream thread: {e}"))?;
        Ok(StreamPublisher {
            stop,
            handle: Some(handle),
        })
    }

    pub fn stop(mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(handle) = self.handle.take() {
            let _ = handle.join();
        }
    }
}

fn run(hub: &FrameHub, port: u16, ingest: &Ingest, fps: u32, stop: &AtomicBool) {
    let started = Instant::now();
    while !stop.load(Ordering::SeqCst) {
        match IngestSocket::connect(port, ingest) {
            Ok(socket) => {
                log(Level::Debug, "stream connected to the sidecar");
                let mut session = Session::new(hub, fps, started, socket);
                if let Err(e) = session.run(stop) {
                    log(Level::Debug, &format!("stream to the sidecar ended: {e}"));
                }
            }
            Err(e) => log(Level::Debug, &format!("stream not connected: {e}")),
        }
        hub.set_wanted_width(None);
        if !stop.load(Ordering::SeqCst) {
            std::thread::sleep(RECONNECT_AFTER);
        }
    }
}

#[derive(Default)]
struct Viewers {
    video: u32,
    mjpeg: u32,
    max_width: u32,
    max_height: u32,
}

struct Session<'a> {
    hub: &'a FrameHub,
    fps: u32,
    started: Instant,
    socket: IngestSocket,
    viewers: Viewers,
    encoder: Option<(EncoderSettings, Box<dyn VideoEncoder>)>,
    /// H.264 goes out (false: none here, or it kept failing).
    video_on: bool,
    video_failures: u32,
    bitrate: Bitrate,
    want_key: bool,
    sent_config: Option<Vec<u8>>,
    last_seq: u64,
    last_video: Option<Instant>,
    last_jpeg: Option<Instant>,
    last_sent: Instant,
}

impl<'a> Session<'a> {
    fn new(hub: &'a FrameHub, fps: u32, started: Instant, socket: IngestSocket) -> Session<'a> {
        Session {
            hub,
            fps,
            started,
            socket,
            viewers: Viewers::default(),
            encoder: None,
            video_on: h264::AVAILABLE,
            video_failures: 0,
            bitrate: Bitrate::new(target_bitrate(1920, 1080, fps)),
            want_key: true,
            sent_config: None,
            last_seq: 0,
            last_video: None,
            last_jpeg: None,
            last_sent: Instant::now(),
        }
    }

    fn run(&mut self, stop: &AtomicBool) -> Result<(), String> {
        while !stop.load(Ordering::SeqCst) {
            for control in self.socket.controls()? {
                self.on_control(control);
            }
            let watching = self.viewers.video + self.viewers.mjpeg > 0;
            let wait = if watching {
                Duration::from_secs_f64(1.0 / self.fps as f64)
            } else {
                IDLE_WAIT
            };
            let fresh = self.hub.wait_newer(self.last_seq, wait);
            if let Some(frame) = &fresh {
                self.last_seq = frame.seq;
            }
            if self.viewers.video > 0 && self.video_on {
                if let Some(frame) = self.due(&fresh, self.last_video, self.want_key) {
                    self.send_video(frame)?;
                }
            } else {
                self.encoder = None;
            }
            if self.viewers.mjpeg > 0
                && self.last_jpeg.is_none_or(|t| t.elapsed() >= MJPEG_INTERVAL)
            {
                if let Some(frame) = self.due(&fresh, self.last_jpeg, false) {
                    self.send_jpeg(&frame)?;
                }
            }
            if let (Some(rate), Some((_, encoder))) = (self.bitrate.tick(), self.encoder.as_mut()) {
                encoder.set_bitrate(rate);
            }
            if self.last_sent.elapsed() > PING_AFTER {
                self.socket.ping()?;
                self.last_sent = Instant::now();
            }
        }
        Ok(())
    }

    /// The frame to send now: a fresh one, else the last one again when a
    /// keyframe is wanted or nothing went out for a while.
    fn due(
        &self,
        fresh: &Option<Arc<Frame>>,
        last: Option<Instant>,
        urgent: bool,
    ) -> Option<Arc<Frame>> {
        fresh.clone().or_else(|| {
            let stale = last.is_none_or(|t| t.elapsed() >= REPEAT_AFTER);
            (urgent || stale).then(|| self.hub.latest()).flatten()
        })
    }

    fn on_control(&mut self, control: Control) {
        match control {
            Control::Viewers {
                video,
                mjpeg,
                max_width,
                max_height,
            } => {
                log(
                    Level::Debug,
                    &format!("viewers: {video} video ({max_width}x{max_height}), {mjpeg} MJPEG"),
                );
                if video > self.viewers.video {
                    self.want_key = true;
                }
                // How wide an MJPEG viewer shows it is not known: the whole of it.
                let width = if mjpeg > 0 { 0 } else { max_width };
                self.hub
                    .set_wanted_width((video + mjpeg > 0).then_some(width));
                self.viewers = Viewers {
                    video,
                    mjpeg,
                    max_width,
                    max_height,
                };
            }
            Control::Keyframe => self.want_key = true,
            Control::Congested => {
                let rate = self.bitrate.congested();
                log(
                    Level::Debug,
                    &format!("a viewer is behind: {} kbit/s", rate / 1000),
                );
                if let Some((_, encoder)) = self.encoder.as_mut() {
                    encoder.set_bitrate(rate);
                }
            }
        }
    }

    /// The encoder's settings for this frame and the viewers' sizes.
    fn settings_for(&self, frame: &Frame) -> EncoderSettings {
        let (max_size, max_fps) = ENCODER_LIMITS;
        let wanted = match (self.viewers.max_width, self.viewers.max_height) {
            (0, _) | (_, 0) => max_size,
            (w, h) => (w.min(max_size.0), h.min(max_size.1)),
        };
        let (width, height) = scale::fit_even((frame.width, frame.height), wanted);
        let fps = if width * height > LARGE_PICTURE {
            self.fps.min(LARGE_PICTURE_FPS)
        } else {
            self.fps.min(max_fps)
        };
        EncoderSettings {
            width,
            height,
            fps,
            bitrate: self.bitrate.current(),
        }
    }

    fn send_video(&mut self, mut frame: Arc<Frame>) -> Result<(), String> {
        let interval = Duration::from_secs_f64(0.9 / self.settings_for(&frame).fps as f64);
        if let Some(rest) = self
            .last_video
            .and_then(|t| interval.checked_sub(t.elapsed()))
            .filter(|_| !self.want_key)
        {
            // Too soon after the last one (the encoded rate is capped): wait
            // the rest, then send the newest frame, never a skipped change.
            std::thread::sleep(rest);
            frame = self.hub.latest().unwrap_or(frame);
            self.last_seq = self.last_seq.max(frame.seq);
        }
        let frame = &*frame;
        let mut settings = self.settings_for(frame);
        let same = |s: &EncoderSettings| {
            (s.width, s.height, s.fps) == (settings.width, settings.height, settings.fps)
        };
        if !self.encoder.as_ref().is_some_and(|(s, _)| same(s)) {
            self.bitrate.retarget(target_bitrate(
                settings.width,
                settings.height,
                settings.fps,
            ));
            settings.bitrate = self.bitrate.current();
            match new_encoder(settings) {
                Ok(encoder) => self.encoder = Some((settings, encoder)),
                Err(e) => return self.video_failed(&format!("no H.264 encoder: {e}")),
            }
            self.want_key = true;
        }
        let Some((_, encoder)) = self.encoder.as_mut() else {
            return Ok(());
        };
        let encode_started = Instant::now();
        let encoded = match encoder.encode(frame, self.want_key) {
            Ok(Some(encoded)) => encoded,
            Ok(None) => return Ok(()),
            Err(e) => return self.video_failed(&format!("H.264 encode failed: {e}")),
        };
        self.video_failures = 0;
        self.last_video = Some(Instant::now());
        if encoded.key {
            self.want_key = false;
            if let Some(config) = encoded
                .config
                .filter(|c| self.sent_config.as_ref() != Some(c))
            {
                self.socket
                    .send(messages::config(settings.width, settings.height, &config))?;
                self.sent_config = Some(config);
            }
        }
        let timestamp = frame
            .captured_at
            .saturating_duration_since(self.started)
            .as_micros() as u64;
        let size = encoded.data.len();
        self.socket
            .send(messages::video(encoded.key, timestamp, &encoded.data))?;
        self.last_sent = Instant::now();
        log(
            Level::Trace,
            &format!(
                "frame {} {}: {size} bytes, encoded in {:.1} ms, sent {:.1} ms after capture",
                frame.seq,
                if encoded.key { "key" } else { "delta" },
                (self.last_sent - encode_started).as_secs_f64() * 1000.0,
                frame.captured_at.elapsed().as_secs_f64() * 1000.0
            ),
        );
        Ok(())
    }

    /// Drops the encoder (the next frame makes a new one); after
    /// MAX_VIDEO_FAILURES in a row, tells the screens to switch to MJPEG.
    fn video_failed(&mut self, error: &str) -> Result<(), String> {
        self.encoder = None;
        self.video_failures += 1;
        log(Level::Warning, error);
        if self.video_failures >= MAX_VIDEO_FAILURES {
            log(
                Level::Warning,
                "no H.264: the screens get the share as MJPEG",
            );
            self.video_on = false;
            self.socket.send(messages::no_video())?;
        }
        Ok(())
    }

    fn send_jpeg(&mut self, frame: &Frame) -> Result<(), String> {
        self.last_jpeg = Some(Instant::now());
        match jpeg::frame_jpeg(frame) {
            Ok(jpeg) => {
                self.socket.send(messages::jpeg(&jpeg))?;
                self.last_sent = Instant::now();
            }
            Err(e) => log(Level::Debug, &format!("JPEG frame not sent: {e}")),
        }
        Ok(())
    }
}
