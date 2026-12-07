//! Windows capture with Windows.Graphics.Capture (the windows-capture
//! crate): the compositor delivers each changed frame as a Direct3D texture,
//! mapped once into CPU memory here (the GPU surfaces upload it once more).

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
use windows_capture::graphics_capture_api::InternalCaptureControl;
use windows_capture::monitor::Monitor;
use windows_capture::settings::{
    ColorFormat, CursorCaptureSettings, DirtyRegionSettings, DrawBorderSettings,
    MinimumUpdateIntervalSettings, SecondaryWindowSettings, Settings,
};
use windows_capture::window::Window;

struct Flags {
    hub: Arc<FrameHub>,
    end: EndSignal,
}

struct Handler {
    hub: Arc<FrameHub>,
    end: EndSignal,
    scratch: Vec<u8>,
}

impl GraphicsCaptureApiHandler for Handler {
    type Flags = Flags;
    type Error = String;

    fn new(ctx: Context<Flags>) -> Result<Self, String> {
        Ok(Handler {
            hub: ctx.flags.hub,
            end: ctx.flags.end,
            scratch: Vec::new(),
        })
    }

    fn on_frame_arrived(
        &mut self,
        frame: &mut WgcFrame,
        _control: InternalCaptureControl,
    ) -> Result<(), String> {
        // Stopped: the hub may already serve the next share.
        if !self.end.is_armed() {
            return Ok(());
        }
        let captured_at = Instant::now();
        let mut buffer = frame.buffer().map_err(|e| e.to_string())?;
        let (width, height) = (buffer.width(), buffer.height());
        let data = buffer.as_nopadding_buffer(&mut self.scratch).to_vec();
        let pixels = Pixels::Cpu {
            data,
            stride: width as usize * 4,
            format: PixelFormat::Bgra,
        };
        self.hub.publish(width, height, captured_at, pixels);
        Ok(())
    }

    fn on_closed(&mut self) -> Result<(), String> {
        self.hub.clear();
        self.end.raise("the shared window was closed".into());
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
    let interval =
        MinimumUpdateIntervalSettings::Custom(Duration::from_secs_f64(1.0 / options.fps as f64));
    let cursor = if options.cursor {
        CursorCaptureSettings::WithCursor
    } else {
        CursorCaptureSettings::WithoutCursor
    };
    let flags = Flags {
        hub: hub.clone(),
        end: end.clone(),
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
            Handler::start_free_threaded(settings(monitor, cursor, interval, flags))
        }
        SourceId::Window(id) => {
            let window = Window::enumerate()
                .map_err(|e| e.to_string())?
                .into_iter()
                .find(|w| w.as_raw_hwnd() as usize as u32 == id)
                .ok_or_else(gone)?;
            Handler::start_free_threaded(settings(window, cursor, interval, flags))
        }
    }
    .map_err(|e| format!("Windows.Graphics.Capture: {e:?}"))?;
    Ok(Box::new(WgcCapture { control, hub, end }))
}

fn settings<T: TryInto<windows_capture::settings::GraphicsCaptureItemType>>(
    item: T,
    cursor: CursorCaptureSettings,
    interval: MinimumUpdateIntervalSettings,
    flags: Flags,
) -> Settings<Flags, T> {
    Settings::new(
        item,
        cursor,
        DrawBorderSettings::WithoutBorder,
        SecondaryWindowSettings::Default,
        interval,
        DirtyRegionSettings::Default,
        ColorFormat::Bgra8,
        flags,
    )
}
