//! macOS capture with ScreenCaptureKit: the window server hands over each
//! changed frame as an IOSurface-backed BGRA buffer in sRGB, at the source's
//! pixel size, on a dispatch queue of ours. Nothing is copied here.

use super::end_signal::EndSignal;
use super::macos_buffer::PixelBuffer;
use super::{Capture, CaptureOptions, PERMISSION_DENIED};
use crate::screen_capture::frame::Pixels;
use crate::screen_capture::frame_hub::FrameHub;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::source_id::SourceId;
use block2::RcBlock;
use dispatch2::{DispatchQueue, DispatchRetained};
use objc2::rc::Retained;
use objc2::runtime::{AnyClass, AnyObject, ProtocolObject};
use objc2::{define_class, msg_send, AllocAnyThread, DefinedClass};
use objc2_core_foundation::{CFArray, CGPoint, CGRect};
use objc2_core_graphics::{
    kCGColorSpaceSRGB, kCGWindowBounds, CGDirectDisplayID, CGDisplayCopyDisplayMode, CGDisplayMode,
    CGGetDisplaysWithPoint, CGMainDisplayID, CGWindowListCopyWindowInfo, CGWindowListOption,
};
use objc2_core_media::{CMSampleBuffer, CMTime, CMTimeFlags};
use objc2_core_video::kCVPixelFormatType_32BGRA;
use objc2_foundation::{
    NSArray, NSDictionary, NSError, NSNumber, NSObject, NSObjectProtocol, NSString,
};
use objc2_screen_capture_kit::{
    SCContentFilter, SCFrameStatus, SCRunningApplication, SCShareableContent, SCStream,
    SCStreamConfiguration, SCStreamDelegate, SCStreamFrameInfoDisplayTime, SCStreamFrameInfoStatus,
    SCStreamOutput, SCStreamOutputType, SCWindow,
};
use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};

/// SCStreamErrorUserDeclined: the screen-recording permission is missing.
const USER_DECLINED: isize = -3801;
const SETUP_TIMEOUT: Duration = Duration::from_secs(10);
/// How often the source's size is checked (a window resized, a display
/// mode changed), so the frames stay at its full resolution.
const SIZE_CHECK_EVERY: Duration = Duration::from_millis(500);
/// Frames ScreenCaptureKit may have out at once: the hub's latest, one
/// being drawn, one being encoded, and room to deliver the next.
const QUEUE_DEPTH: isize = 6;

/// ScreenCaptureKit exists (macOS 12.3+; the app runs on older systems
/// with the polling fallback).
pub fn available() -> bool {
    AnyClass::get(c"SCStream").is_some()
}

/// An Objective-C object that may cross threads: ScreenCaptureKit's objects
/// are used from its queues and ours, as Apple's own samples do.
pub(crate) struct Shared<T: ?Sized>(pub(crate) Retained<T>);
unsafe impl<T: ?Sized> Send for Shared<T> {}
unsafe impl<T: ?Sized> Sync for Shared<T> {}

struct State {
    source: SourceId,
    options: CaptureOptions,
    hub: Arc<FrameHub>,
    end: EndSignal,
    stopped: AtomicBool,
    size: Mutex<(u32, u32)>,
    size_checked_at: Mutex<Instant>,
    stream: OnceLock<Shared<SCStream>>,
}

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "ChurchHubScreenCaptureOutput"]
    #[ivars = Arc<State>]
    struct StreamOutput;

    unsafe impl NSObjectProtocol for StreamOutput {}

    unsafe impl SCStreamOutput for StreamOutput {
        #[unsafe(method(stream:didOutputSampleBuffer:ofType:))]
        fn stream_did_output(
            &self,
            _stream: &SCStream,
            sample: &CMSampleBuffer,
            kind: SCStreamOutputType,
        ) {
            if kind == SCStreamOutputType::Screen {
                self.ivars().on_sample(sample);
            }
        }
    }

    unsafe impl SCStreamDelegate for StreamOutput {
        #[unsafe(method(stream:didStopWithError:))]
        fn stream_did_stop(&self, _stream: &SCStream, error: &NSError) {
            let state = self.ivars();
            if state.stopped.load(Ordering::SeqCst) {
                return;
            }
            log(Level::Warning, &format!("capture stopped by the system: {}", describe(error)));
            state.hub.clear();
            state.end.raise(describe(error));
        }
    }
);

impl StreamOutput {
    fn new(state: Arc<State>) -> Retained<StreamOutput> {
        let this = Self::alloc().set_ivars(state);
        unsafe { msg_send![super(this), init] }
    }
}

struct SckCapture {
    state: Arc<State>,
    stream: Shared<SCStream>,
    _output: Shared<StreamOutput>,
    _queue: DispatchRetained<DispatchQueue>,
}

impl Capture for SckCapture {
    fn stop(self: Box<Self>) {
        self.state.end.disarm();
        self.state.stopped.store(true, Ordering::SeqCst);
        unsafe { self.stream.0.stopCaptureWithCompletionHandler(None) };
        self.state.hub.clear();
        log(Level::Debug, "ScreenCaptureKit stream stopped");
    }
}

pub fn start(
    source: SourceId,
    options: CaptureOptions,
    hub: Arc<FrameHub>,
    end: EndSignal,
) -> Result<Box<dyn Capture>, String> {
    // Connects to the window server first: ScreenCaptureKit asserts on a
    // process that never touched CoreGraphics (the app always has; a
    // headless test or tool may not).
    let _ = CGMainDisplayID();
    let content = shareable_content()?;
    let filter = content_filter(&content.0, source)?;
    let size =
        pixel_size(source).ok_or_else(|| format!("source {source} is no longer available"))?;
    let config = configuration(size, options);
    let state = Arc::new(State {
        source,
        options,
        hub,
        end,
        stopped: AtomicBool::new(false),
        size: Mutex::new(size),
        size_checked_at: Mutex::new(Instant::now()),
        stream: OnceLock::new(),
    });
    let output = StreamOutput::new(state.clone());
    let delegate = ProtocolObject::<dyn SCStreamDelegate>::from_ref(&*output);
    let stream = unsafe {
        SCStream::initWithFilter_configuration_delegate(
            SCStream::alloc(),
            &filter,
            &config,
            Some(delegate),
        )
    };
    let queue = DispatchQueue::new("church-hub.screen-capture", None);
    let handler = ProtocolObject::<dyn SCStreamOutput>::from_ref(&*output);
    unsafe {
        stream.addStreamOutput_type_sampleHandlerQueue_error(
            handler,
            SCStreamOutputType::Screen,
            Some(&queue),
        )
    }
    .map_err(|e| describe(&e))?;
    let _ = state.stream.set(Shared(stream.clone()));
    start_capture(&stream)?;
    log(
        Level::Debug,
        &format!("ScreenCaptureKit stream {}x{}", size.0, size.1),
    );
    Ok(Box::new(SckCapture {
        state,
        stream: Shared(stream),
        _output: Shared(output),
        _queue: queue,
    }))
}

impl State {
    fn on_sample(&self, sample: &CMSampleBuffer) {
        if self.stopped.load(Ordering::SeqCst) {
            return;
        }
        let info = FrameInfo::of(sample);
        if info.status == SCFrameStatus::Stopped {
            self.hub.clear();
            self.end.raise("the shared source went away".into());
            return;
        }
        // Idle (nothing changed), blank or suspended (display asleep): the
        // last frame stays on the screens.
        if info.status != SCFrameStatus::Complete && info.status != SCFrameStatus::Started {
            log(Level::Trace, &format!("frame skipped: status {}", info.status.0));
            return;
        }
        let Some(image) = (unsafe { sample.image_buffer() }) else {
            return;
        };
        let buffer = PixelBuffer::new(image);
        let (width, height) = buffer.size();
        let captured_at = info
            .display_time
            .map_or_else(Instant::now, mach_time_to_instant);
        let seq = self
            .hub
            .publish(width, height, captured_at, Pixels::Surface(buffer));
        log(
            Level::Trace,
            &format!(
                "frame {seq} {width}x{height}, {:.1} ms after display",
                captured_at.elapsed().as_secs_f64() * 1000.0
            ),
        );
        self.follow_size();
    }

    /// Reconfigures the stream when the source's pixel size changed, so a
    /// resized window is neither scaled down nor padded.
    fn follow_size(&self) {
        {
            let mut checked = self.size_checked_at.lock();
            if checked.elapsed() < SIZE_CHECK_EVERY {
                return;
            }
            *checked = Instant::now();
        }
        let Some(size) = pixel_size(self.source) else {
            return;
        };
        if *self.size.lock() == size {
            return;
        }
        *self.size.lock() = size;
        let Some(stream) = self.stream.get() else {
            return;
        };
        log(
            Level::Info,
            &format!("source resized to {}x{}", size.0, size.1),
        );
        let config = configuration(size, self.options);
        unsafe {
            stream
                .0
                .updateConfiguration_completionHandler(&config, None)
        };
    }
}

struct FrameInfo {
    status: SCFrameStatus,
    display_time: Option<u64>,
}

impl FrameInfo {
    fn of(sample: &CMSampleBuffer) -> FrameInfo {
        let mut info = FrameInfo {
            status: SCFrameStatus::Complete,
            display_time: None,
        };
        let Some(array) = (unsafe { sample.sample_attachments_array(false) }) else {
            return info;
        };
        // CFArray of CFDictionary, toll-free bridged to Foundation.
        let array: &NSArray<NSDictionary<NSString, AnyObject>> =
            unsafe { &*(&*array as *const CFArray).cast() };
        let Some(attachments) = array.firstObject() else {
            return info;
        };
        let number = |key: &NSString| {
            attachments
                .objectForKey(key)
                .and_then(|value| value.downcast::<NSNumber>().ok())
        };
        if let Some(status) = number(unsafe { SCStreamFrameInfoStatus }) {
            info.status = SCFrameStatus(status.integerValue());
        }
        info.display_time =
            number(unsafe { SCStreamFrameInfoDisplayTime }).map(|t| t.unsignedLongLongValue());
        info
    }
}

fn configuration(size: (u32, u32), options: CaptureOptions) -> Retained<SCStreamConfiguration> {
    unsafe {
        let config = SCStreamConfiguration::new();
        config.setWidth(size.0 as usize);
        config.setHeight(size.1 as usize);
        config.setMinimumFrameInterval(CMTime {
            value: 1,
            timescale: options.fps as i32,
            flags: CMTimeFlags::Valid,
            epoch: 0,
        });
        config.setPixelFormat(kCVPixelFormatType_32BGRA);
        config.setColorSpaceName(kCGColorSpaceSRGB);
        config.setQueueDepth(QUEUE_DEPTH);
        config.setShowsCursor(options.cursor);
        config
    }
}

/// Waits for an Objective-C completion handler on another queue.
fn wait<T: Send + 'static>(start: impl FnOnce(mpsc::Sender<T>)) -> Result<T, String> {
    let (tx, rx) = mpsc::channel();
    start(tx);
    rx.recv_timeout(SETUP_TIMEOUT)
        .map_err(|_| "ScreenCaptureKit did not answer".to_string())
}

pub(crate) fn shareable_content() -> Result<Shared<SCShareableContent>, String> {
    wait(|tx| {
        let block = RcBlock::new(
            move |content: *mut SCShareableContent, error: *mut NSError| {
                let result = match unsafe { Retained::retain(content) } {
                    Some(content) => Ok(Shared(content)),
                    None => Err(unsafe { error.as_ref() }
                        .map_or_else(|| "no shareable content".into(), describe)),
                };
                let _ = tx.send(result);
            },
        );
        unsafe {
            SCShareableContent::getShareableContentExcludingDesktopWindows_onScreenWindowsOnly_completionHandler(
                true, false, &block,
            )
        };
    })?
}

fn start_capture(stream: &SCStream) -> Result<(), String> {
    wait(|tx| {
        let block = RcBlock::new(move |error: *mut NSError| {
            let _ = tx.send(unsafe { error.as_ref() }.map(describe));
        });
        unsafe { stream.startCaptureWithCompletionHandler(Some(&block)) };
    })?
    .map_or(Ok(()), Err)
}

/// A whole display (without Church Hub's own windows: a projector window on
/// the shared display would mirror itself forever), or one window.
pub(crate) fn content_filter(
    content: &SCShareableContent,
    source: SourceId,
) -> Result<Retained<SCContentFilter>, String> {
    let gone = || format!("source {source} is no longer available");
    unsafe {
        match source {
            SourceId::Monitor(id) => {
                let display = content
                    .displays()
                    .iter()
                    .find(|d| d.displayID() == id)
                    .ok_or_else(gone)?;
                let own_pid = std::process::id() as i32;
                let own: Vec<Retained<SCRunningApplication>> = content
                    .applications()
                    .iter()
                    .filter(|a| a.processID() == own_pid)
                    .collect();
                let own = NSArray::from_retained_slice(&own);
                Ok(
                    SCContentFilter::initWithDisplay_excludingApplications_exceptingWindows(
                        SCContentFilter::alloc(),
                        &display,
                        &own,
                        &NSArray::new(),
                    ),
                )
            }
            SourceId::Window(id) => {
                let window: Retained<SCWindow> = content
                    .windows()
                    .iter()
                    .find(|w| w.windowID() == id)
                    .ok_or_else(gone)?;
                Ok(SCContentFilter::initWithDesktopIndependentWindow(
                    SCContentFilter::alloc(),
                    &window,
                ))
            }
        }
    }
}

/// The source's current size in pixels.
fn pixel_size(source: SourceId) -> Option<(u32, u32)> {
    match source {
        SourceId::Monitor(id) => {
            let mode = CGDisplayCopyDisplayMode(id)?;
            Some((
                CGDisplayMode::pixel_width(Some(&mode)) as u32,
                CGDisplayMode::pixel_height(Some(&mode)) as u32,
            ))
        }
        SourceId::Window(id) => {
            let bounds = window_bounds(id)?;
            let scale = display_scale_at(CGPoint::new(
                bounds.origin.x + bounds.size.width / 2.0,
                bounds.origin.y + bounds.size.height / 2.0,
            ));
            let even = |v: f64| ((v * scale).round() as u32).max(2);
            Some((even(bounds.size.width), even(bounds.size.height)))
        }
    }
}

fn window_bounds(id: u32) -> Option<CGRect> {
    let list = CGWindowListCopyWindowInfo(CGWindowListOption::OptionIncludingWindow, id)?;
    let list: &NSArray<NSDictionary<NSString, AnyObject>> =
        unsafe { &*(&*list as *const CFArray).cast() };
    let info = list.firstObject()?;
    let key: &NSString = unsafe { &*(kCGWindowBounds as *const _ as *const NSString) };
    let bounds = info.objectForKey(key)?.downcast::<NSDictionary>().ok()?;
    let value = |name: &str| {
        bounds
            .objectForKey(&NSString::from_str(name))
            .and_then(|v| v.downcast::<NSNumber>().ok())
            .map(|n| n.doubleValue())
    };
    Some(CGRect::new(
        CGPoint::new(value("X")?, value("Y")?),
        objc2_core_foundation::CGSize::new(value("Width")?, value("Height")?),
    ))
}

/// Pixels per point of the display under `point` (2 on Retina screens).
fn display_scale_at(point: CGPoint) -> f64 {
    let mut display: CGDirectDisplayID = 0;
    let mut count = 0u32;
    unsafe { CGGetDisplaysWithPoint(point, 1, &mut display, &mut count) };
    if count == 0 {
        return 1.0;
    }
    CGDisplayCopyDisplayMode(display).map_or(1.0, |mode| {
        CGDisplayMode::pixel_width(Some(&mode)) as f64
            / CGDisplayMode::width(Some(&mode)).max(1) as f64
    })
}

fn describe(error: &NSError) -> String {
    if error.code() == USER_DECLINED {
        return PERMISSION_DENIED.to_string();
    }
    error.localizedDescription().to_string()
}

#[repr(C)]
struct MachTimebase {
    numer: u32,
    denom: u32,
}

extern "C" {
    fn mach_absolute_time() -> u64;
    fn mach_timebase_info(info: *mut MachTimebase) -> i32;
}

/// When `mach_time` (the moment the frame was on the display) was, as an
/// Instant: latency is measured from there.
fn mach_time_to_instant(mach_time: u64) -> Instant {
    static TIMEBASE: OnceLock<(u32, u32)> = OnceLock::new();
    let (numer, denom) = *TIMEBASE.get_or_init(|| {
        let mut info = MachTimebase { numer: 1, denom: 1 };
        unsafe { mach_timebase_info(&mut info) };
        (info.numer, info.denom.max(1))
    });
    let now = unsafe { mach_absolute_time() };
    let ago_ns = now.saturating_sub(mach_time) as u128 * numer as u128 / denom as u128;
    let ago = Duration::from_nanos(ago_ns.min(1_000_000_000) as u64);
    Instant::now().checked_sub(ago).unwrap_or_else(Instant::now)
}
