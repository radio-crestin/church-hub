//! Windows capture with Windows.Graphics.Capture (the windows-capture
//! crate): the compositor delivers each changed frame as a Direct3D texture,
//! mapped once into CPU memory here (the GPU surfaces upload it once more).
//! Works from Windows 10 1903; the newer session options (no yellow border,
//! cursor toggle, update interval) are asked for only where Windows has
//! them, and the rate is capped here as well.

use super::end_signal::EndSignal;
use super::{Capture, CaptureOptions};
use crate::screen_capture::frame::{PixelFormat, Pixels};
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use std::sync::Arc;
use std::time::{Duration, Instant};
use windows_capture::capture::{CaptureControl, Context, GraphicsCaptureApiHandler};
use windows_capture::frame::Frame as WgcFrame;
use windows_capture::graphics_capture_api::{GraphicsCaptureApi, InternalCaptureControl};
use windows_capture::monitor::Monitor;
use windows_capture::settings::{
    ColorFormat, CursorCaptureSettings, DirtyRegionSettings, DrawBorderSettings,
    GraphicsCaptureItemType, MinimumUpdateIntervalSettings, SecondaryWindowSettings, Settings,
};
use windows_capture::window::Window;

struct Flags {
    hub: Arc<FrameHub>,
    end: EndSignal,
    min_interval: Duration,
}

struct Handler {
    flags: Flags,
    last_frame: Option<Instant>,
    scratch: Vec<u8>,
}

impl GraphicsCaptureApiHandler for Handler {
    type Flags = Flags;
    type Error = String;

    fn new(ctx: Context<Flags>) -> Result<Self, String> {
        Ok(Handler {
            flags: ctx.flags,
            last_frame: None,
            scratch: Vec::new(),
        })
    }

    fn on_frame_arrived(
        &mut self,
        frame: &mut WgcFrame,
        _control: InternalCaptureControl,
    ) -> Result<(), String> {
        // Stopped: the hub may already serve the next share.
        if !self.flags.end.is_armed() {
            return Ok(());
        }
        // Above the chosen rate (a fast display without the update-interval
        // option): this frame is skipped, the next change brings a new one.
        let captured_at = Instant::now();
        if self
            .last_frame
            .is_some_and(|t| captured_at - t < self.flags.min_interval)
        {
            return Ok(());
        }
        self.last_frame = Some(captured_at);
        let buffer = frame.buffer().map_err(|e| e.to_string())?;
        let (width, height) = (buffer.width(), buffer.height());
        let data = buffer.as_nopadding_buffer(&mut self.scratch).to_vec();
        let pixels = Pixels::Cpu {
            data,
            stride: width as usize * 4,
            format: PixelFormat::Bgra,
        };
        self.flags.hub.publish(width, height, captured_at, pixels);
        Ok(())
    }

    fn on_closed(&mut self) -> Result<(), String> {
        self.flags.hub.clear();
        self.flags.end.raise("the shared window was closed".into());
        Ok(())
    }
}

struct WgcCapture {
    control: CaptureControl<Handler, String>,
    hub: Arc<FrameHub>,
    end: EndSignal,
}

impl Capture for WgcCapture {
    fn stop(self: Box<Self>) {
        self.end.disarm();
        if let Err(e) = self.control.stop() {
            log(Level::Debug, &format!("capture stop: {e:?}"));
        }
        self.hub.clear();
    }
}

pub fn start(
    source: SourceId,
    options: CaptureOptions,
    hub: Arc<FrameHub>,
    end: EndSignal,
) -> Result<Box<dyn Capture>, String> {
    let flags = Flags {
        hub: hub.clone(),
        end: end.clone(),
        // A little under the frame time, so a display's own rate passes.
        min_interval: Duration::from_secs_f64(0.9 / options.fps as f64),
    };
    let gone = || format!("source {source} is no longer available");
    // xcap's ids are the HMONITOR / HWND truncated to 32 bits.
    let control = match source {
        SourceId::Monitor(id) => {
            let monitor = Monitor::enumerate()
                .map_err(|e| e.to_string())?
                .into_iter()
                .find(|m| m.as_raw_hmonitor() as usize as u32 == id)
                .ok_or_else(gone)?;
            Handler::start_free_threaded(settings(monitor, options, flags))
        }
        SourceId::Window(id) => {
            let window = Window::enumerate()
                .map_err(|e| e.to_string())?
                .into_iter()
                .find(|w| w.as_raw_hwnd() as usize as u32 == id)
                .ok_or_else(gone)?;
            Handler::start_free_threaded(settings(window, options, flags))
        }
    }
    .map_err(|e| format!("Windows.Graphics.Capture: {e:?}"))?;
    Ok(Box::new(WgcCapture { control, hub, end }))
}

/// The session options, each newer one only where this Windows has it
/// (asking for a missing one fails the whole capture).
fn settings<T: TryInto<GraphicsCaptureItemType>>(
    item: T,
    options: CaptureOptions,
    flags: Flags,
) -> Settings<Flags, T> {
    let has = |supported: Result<bool, _>| supported.unwrap_or(false);
    let cursor = match (
        has(GraphicsCaptureApi::is_cursor_settings_supported()),
        options.cursor,
    ) {
        (false, _) => CursorCaptureSettings::Default,
        (true, true) => CursorCaptureSettings::WithCursor,
        (true, false) => CursorCaptureSettings::WithoutCursor,
    };
    let border = if has(GraphicsCaptureApi::is_border_settings_supported()) {
        DrawBorderSettings::WithoutBorder
    } else {
        DrawBorderSettings::Default
    };
    let interval = if has(GraphicsCaptureApi::is_minimum_update_interval_supported()) {
        MinimumUpdateIntervalSettings::Custom(flags.min_interval)
    } else {
        MinimumUpdateIntervalSettings::Default
    };
    Settings::new(
        item,
        cursor,
        border,
        SecondaryWindowSettings::Default,
        interval,
        DirtyRegionSettings::Default,
        ColorFormat::Bgra8,
        flags,
    )
}
