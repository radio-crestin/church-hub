//! What a plugin format (VST3, CLAP) implements for the plugin host: `Backend` on the main thread
//! (loading, parameters, state, presets, the editor window) and `AudioProcess` on the audio thread.
//!
//! The host calls a `Backend` only from its main thread, one call at a time, and never while the
//! audio side is processing a block (it holds the audio side's lock around `activate`,
//! `deactivate`, `set_state` and `load_program`).

use plugin_protocol::protocol::{ParamDesc, PluginDescription};

/// A parameter change on its way to the audio thread: the plugin's id and its value in the
/// format's own terms (VST3: normalized 0-1; CLAP: plain).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct ParamChange {
    pub id: u32,
    pub value: f64,
}

/// Where the plugin's editor goes: the native view or window to embed it in.
#[derive(Debug, Clone, Copy)]
pub enum ParentWindow {
    /// An NSView* (macOS).
    Cocoa(*mut std::ffi::c_void),
    /// An HWND (Windows).
    Win32(*mut std::ffi::c_void),
    /// An X11 window id (Linux).
    X11(u64),
}

/// What happened on the plugin's side since the last `take_notices` (its own window, its
/// restart requests): the host turns these into events for the engine.
#[derive(Debug, Clone, PartialEq)]
pub enum Notice {
    /// The user changed a parameter in the plugin's window: `Backend::param` has its new value.
    ParamChanged { id: u32 },
    /// Names, ranges or values of many parameters changed (a preset loaded from the plugin's own menu).
    ParamsChanged,
    LatencyChanged,
    /// The plugin wants to be deactivated and activated again (VST3 kReloadComponent, CLAP
    /// request_restart).
    RestartRequested,
    /// The plugin asked for `Backend::idle` on the main thread soon (CLAP request_callback).
    CallbackRequested,
    /// Its editor asked to be resized (width, height in pixels).
    ResizeEditor { width: u32, height: u32 },
    /// The plugin's state changed without a parameter (VST3 setDirty).
    Dirty,
}

pub trait Backend {
    /// The plugin as the scan describes it (with `path` filled in).
    fn description(&self) -> PluginDescription;

    /// How its buses were set up for `channels` ("stereo in, stereo out").
    fn layout(&self) -> String;

    /// Prepares for processing at this rate and maximum block size, and returns the audio side.
    fn activate(&mut self, sample_rate: f64, max_block: u32) -> Result<Box<dyn AudioProcess>, String>;

    /// Stops processing; takes the audio side back (it may hold the plugin's audio processor).
    fn deactivate(&mut self, audio: Box<dyn AudioProcess>);

    /// Samples of delay the plugin reports now.
    fn latency(&mut self) -> u32;

    /// Every parameter with its value now.
    fn params(&mut self) -> Vec<ParamDesc>;

    /// One parameter now (after a `Notice::ParamChanged`).
    fn param(&mut self, id: u32) -> Option<ParamDesc>;

    /// Sets a parameter by its value in plain units (as `ParamDesc` gives them), for the plugin's
    /// controller and window, and queues it for the audio side (`ParamChange`).
    fn set_param(&mut self, id: u32, plain: f64) -> Result<(), String>;

    /// The plain value the plugin reads `text` as ("-12 dB" → -12), when it can.
    fn text_to_value(&mut self, id: u32, text: &str) -> Option<f64>;

    /// The plugin's whole state: VST3 a .vstpreset file's bytes, CLAP its state stream.
    fn state(&mut self) -> Result<Vec<u8>, String>;

    fn set_state(&mut self, data: &[u8]) -> Result<(), String>;

    /// The plugin's factory presets, by name, in its own order.
    fn programs(&mut self) -> Vec<String>;

    fn load_program(&mut self, index: u32) -> Result<(), String>;

    fn has_editor(&mut self) -> bool;

    /// Embeds the plugin's editor in `parent`; returns its size in pixels.
    fn open_editor(&mut self, parent: ParentWindow) -> Result<(u32, u32), String>;

    /// The window was resized by the user: tells the editor (returns the size it accepted).
    fn resize_editor(&mut self, _width: u32, _height: u32) -> Option<(u32, u32)> {
        None
    }

    fn close_editor(&mut self);

    /// Main-thread housekeeping, called a few times a second and after `Notice::CallbackRequested`
    /// (CLAP on_main_thread, applying what the audio side reported back).
    fn idle(&mut self) {}

    fn take_notices(&mut self) -> Vec<Notice>;
}

/// The plugin's audio side, moved to the host's audio thread between `activate` and `deactivate`.
pub trait AudioProcess: Send {
    /// Processes `frames` (≤ the activated maximum) from `inputs` into `outputs`: planar, one
    /// slice per channel of the slot (1 = mono, 2 = stereo, more: the extra ones get copies of
    /// left and right). Applies the `ParamChange`s queued since the last block first.
    /// Real-time: no allocation, locks or system calls of its own.
    fn process(&mut self, inputs: &[&[f32]], outputs: &mut [&mut [f32]], frames: usize);

    /// Stops processing, on the thread that processed (CLAP's audio-thread `stop_processing`),
    /// before the audio side goes back to `Backend::deactivate`. A block after it is silent.
    fn stop(&mut self) {}
}
