//! CLAP plugins (clack-host, MIT/Apache-2.0).
//!
//! The plugin lives on the main thread (`ClapBackend`); while active, its processor is on the
//! audio thread (`audio::ClapAudio`). Parameter changes go to it through a ring and come back the
//! same way; what the plugin asks for from any thread lands in `host::Inbox`.

mod audio;
mod entry;
#[cfg(target_os = "linux")]
mod fds;
mod host;
mod params;
mod ports;

use crate::backend::{AudioProcess, Backend, Notice, ParamChange, ParentWindow};
use audio::{ClapAudio, Home, Rings};
use plugin_protocol::protocol::{category_of, Format, ParamDesc, PluginDescription};
use clack_extensions::audio_ports::PluginAudioPorts;
use clack_extensions::gui::{GuiApiType, GuiConfiguration, GuiSize, PluginGui, Window};
use clack_extensions::latency::PluginLatency;
use clack_extensions::params::PluginParams;
use clack_extensions::state::PluginState;
use clack_extensions::timer::PluginTimer;
use clack_host::events::event_types::ParamValueEvent;
use clack_host::plugin::PluginDescriptor;
use clack_host::prelude::*;
use host::{Host, Inbox, MainThread, Shared};
use params::ParamSink;
use ports::Ports;
use std::collections::HashMap;
use std::ffi::CString;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

/// Parameter changes that can wait for the audio thread at once.
const PARAM_RING: usize = 4096;

pub fn scan(path: &Path) -> Result<Vec<PluginDescription>, String> {
    let entry = entry::load(path)?;
    let factory = entry.get_plugin_factory().ok_or("The plugin has no plugin factory")?;
    Ok(factory.plugin_descriptors().filter_map(describe).collect())
}

pub fn load(path: &Path, uid: &str, channels: usize) -> Result<Box<dyn Backend>, String> {
    Ok(Box::new(ClapBackend::load(path, uid, channels)?))
}

fn describe(descriptor: &PluginDescriptor) -> Option<PluginDescription> {
    let text = |s: Option<&std::ffi::CStr>| s.map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let features: Vec<String> = descriptor.features().map(|f| f.to_string_lossy().into_owned()).collect();
    let has = |name: &str| features.iter().any(|f| f == name);
    Some(PluginDescription {
        format: Format::Clap,
        uid: descriptor.id()?.to_string_lossy().into_owned(),
        name: text(descriptor.name()),
        vendor: text(descriptor.vendor()),
        version: text(descriptor.version()),
        category: category_of(&features).to_string(),
        effect: has("audio-effect") && !has("instrument"),
        features,
        path: String::new(),
    })
}

/// The extensions the plugin has (fetched once it's created).
struct Extensions {
    params: Option<PluginParams>,
    state: Option<PluginState>,
    latency: Option<PluginLatency>,
    gui: Option<PluginGui>,
    timer: Option<PluginTimer>,
    audio_ports: Option<PluginAudioPorts>,
    #[cfg(target_os = "linux")]
    posix_fd: Option<clack_extensions::posix_fd::PluginPosixFd>,
}

/// The main thread's ends of the parameter rings, while active.
struct Active {
    to_audio: rtrb::Producer<ParamChange>,
    from_audio: rtrb::Consumer<ParamChange>,
    /// Changes pushed so far; `applied` counts those the audio side took.
    sent: u64,
    applied: Arc<AtomicU64>,
}

pub struct ClapBackend {
    instance: PluginInstance<Host>,
    inbox: Arc<Inbox>,
    ext: Extensions,
    description: PluginDescription,
    channels: usize,
    ports: Ports,
    active: Option<Active>,
    home: Home,
    /// Values set while active that the audio side may not have taken yet: id → (sent, value).
    pending: HashMap<u32, (u64, f64)>,
    notices: Vec<Notice>,
    editor_open: bool,
    /// The latency the plugin reported when last activated (CLAP only tells while active).
    latency: u32,
}

impl ClapBackend {
    pub fn load(path: &Path, uid: &str, channels: usize) -> Result<ClapBackend, String> {
        let entry = entry::load(path)?;
        let factory = entry.get_plugin_factory().ok_or("The plugin has no plugin factory")?;
        let mut description = factory
            .plugin_descriptors()
            .filter_map(describe)
            .find(|d| d.uid == uid)
            .ok_or_else(|| format!("{} has no plugin {uid}", path.display()))?;
        description.path = path.to_string_lossy().into_owned();
        let id = CString::new(uid).map_err(|e| e.to_string())?;
        let host_info = HostInfo::new("Church Hub", "Church Hub", "https://github.com/radio-crestin/church-hub", env!("CARGO_PKG_VERSION")).map_err(|e| e.to_string())?;
        let inbox = Arc::new(Inbox::default());
        let (shared_inbox, main_inbox) = (inbox.clone(), inbox.clone());
        let mut instance = PluginInstance::<Host>::new(move |_: &()| Shared { inbox: shared_inbox }, move |_: &Shared| MainThread::new(main_inbox), &entry, &id, &host_info)
            .map_err(|e| format!("{} wouldn't start: {e}", description.name))?;
        let plugin = instance.plugin_shared_handle();
        let ext = Extensions {
            params: plugin.get_extension(),
            state: plugin.get_extension(),
            latency: plugin.get_extension(),
            gui: plugin.get_extension(),
            timer: plugin.get_extension(),
            audio_ports: plugin.get_extension(),
            #[cfg(target_os = "linux")]
            posix_fd: plugin.get_extension(),
        };
        let ports = Ports::read(ext.audio_ports, &instance.plugin_handle());
        Ok(ClapBackend {
            instance,
            inbox,
            ext,
            description,
            channels,
            ports,
            active: None,
            home: Arc::new(Mutex::new(None)),
            pending: HashMap::new(),
            notices: Vec::new(),
            editor_open: false,
            latency: 0,
        })
    }

    /// Deactivates the processor the audio side handed back, if it did.
    fn reclaim(&mut self) {
        let processor = self.home.lock().ok().and_then(|mut home| home.take());
        if let Some(processor) = processor {
            self.instance.deactivate(processor.into_stopped());
        }
    }

    /// Hands `changes` to the plugin on the main thread (only while inactive); what it reports
    /// back about other parameters becomes notices.
    fn flush(&mut self, changes: &[ParamChange]) {
        let Some(ext) = self.ext.params else { return };
        let Some(mut plugin) = self.instance.inactive_plugin_handle() else { return };
        let events: Vec<ParamValueEvent> = changes.iter().filter_map(params::event).collect();
        let mut reported = Vec::new();
        let mut sink = ParamSink(|change: ParamChange| reported.push(change));
        ext.flush(&mut plugin, &InputEvents::from_buffer(&events), &mut OutputEvents::from_buffer(&mut sink));
        for change in reported.into_iter().filter(|r| !changes.iter().any(|c| c.id == r.id)) {
            self.report(change.id);
        }
    }

    fn report(&mut self, id: u32) {
        let notice = Notice::ParamChanged { id };
        if !self.notices.contains(&notice) {
            self.notices.push(notice);
        }
    }

    /// The parameter changes the plugin made on the audio thread.
    fn drain_audio(&mut self) {
        let Some(active) = self.active.as_mut() else { return };
        let mut ids = Vec::new();
        while let Ok(change) = active.from_audio.pop() {
            ids.push(change.id);
        }
        ids.into_iter().for_each(|id| self.report(id));
    }

    /// The value set for `id` that the plugin may not have yet.
    fn unapplied(&self, id: u32) -> Option<f64> {
        let applied = self.active.as_ref()?.applied.load(Ordering::Acquire);
        self.pending.get(&id).filter(|(sent, _)| *sent > applied).map(|&(_, value)| value)
    }

    fn fire_timers(&mut self) {
        let Some(timer) = self.ext.timer else { return };
        let due = self.instance.access_handler(|main: &MainThread| main.timers.borrow_mut().due(Instant::now()));
        let plugin = self.instance.plugin_handle();
        for id in due {
            timer.on_timer(&plugin, id);
        }
    }

    /// Hands the plugin the file descriptors of its that are ready (posix-fd-support).
    #[cfg(target_os = "linux")]
    fn fire_fds(&mut self) {
        let Some(posix_fd) = self.ext.posix_fd else { return };
        let ready = self.instance.access_handler(|main: &MainThread| main.fds.borrow().ready());
        let plugin = self.instance.plugin_handle();
        for (fd, flags) in ready {
            posix_fd.on_fd(&plugin, fd, flags);
        }
    }
}

impl Backend for ClapBackend {
    fn description(&self) -> PluginDescription {
        self.description.clone()
    }

    fn layout(&self) -> String {
        self.ports.describe(self.channels)
    }

    fn activate(&mut self, sample_rate: f64, max_block: u32) -> Result<Box<dyn AudioProcess>, String> {
        self.reclaim();
        self.ports = Ports::read(self.ext.audio_ports, &self.instance.plugin_handle());
        let config = PluginAudioConfiguration { sample_rate, min_frames_count: 1, max_frames_count: max_block.max(1) };
        let processor = self.instance.activate(|_, _| (), config).map_err(|e| format!("{} wouldn't activate: {e}", self.description.name))?;
        let (to_audio, to_plugin) = rtrb::RingBuffer::new(PARAM_RING);
        let (from_plugin, from_audio) = rtrb::RingBuffer::new(PARAM_RING);
        let applied = Arc::new(AtomicU64::new(0));
        self.active = Some(Active { to_audio, from_audio, sent: 0, applied: applied.clone() });
        self.pending.clear();
        self.latency = self.ext.latency.map_or(0, |ext| ext.get(&self.instance.plugin_handle()));
        let rings = Rings { to_plugin, from_plugin, applied };
        Ok(Box::new(ClapAudio::new(processor, self.home.clone(), rings, &self.ports, max_block.max(1))))
    }

    fn deactivate(&mut self, audio: Box<dyn AudioProcess>) {
        drop(audio);
        self.drain_audio();
        let unapplied: Vec<ParamChange> = self.pending.keys().filter_map(|&id| Some(ParamChange { id, value: self.unapplied(id)? })).collect();
        self.active = None;
        self.pending.clear();
        self.reclaim();
        self.flush(&unapplied);
    }

    fn latency(&mut self) -> u32 {
        match (self.ext.latency, &self.active) {
            (Some(ext), Some(_)) => ext.get(&self.instance.plugin_handle()),
            _ => self.latency,
        }
    }

    fn params(&mut self) -> Vec<ParamDesc> {
        let Some(ext) = self.ext.params else { return Vec::new() };
        let unapplied: HashMap<u32, f64> = self.pending.keys().filter_map(|&id| Some((id, self.unapplied(id)?))).collect();
        let plugin = self.instance.plugin_handle();
        params::all(&ext, &plugin)
            .iter()
            .map(|info| {
                let value = unapplied.get(&info.id).copied().unwrap_or_else(|| params::value(&ext, &plugin, info));
                params::describe(&ext, &plugin, info, value)
            })
            .collect()
    }

    fn param(&mut self, id: u32) -> Option<ParamDesc> {
        let ext = self.ext.params?;
        let unapplied = self.unapplied(id);
        let plugin = self.instance.plugin_handle();
        let info = params::find(&ext, &plugin, id)?;
        let value = unapplied.unwrap_or_else(|| params::value(&ext, &plugin, &info));
        Some(params::describe(&ext, &plugin, &info, value))
    }

    fn set_param(&mut self, id: u32, plain: f64) -> Result<(), String> {
        let ext = self.ext.params.ok_or("The plugin has no parameters")?;
        let info = params::find(&ext, &self.instance.plugin_handle(), id).ok_or_else(|| format!("No parameter {id}"))?;
        let change = ParamChange { id, value: info.coerce(plain) };
        match self.active.as_mut() {
            Some(active) => {
                active.to_audio.push(change).map_err(|_| "Too many parameter changes at once; try again in a moment")?;
                active.sent += 1;
                self.pending.insert(id, (active.sent, change.value));
            }
            None => self.flush(&[change]),
        }
        Ok(())
    }

    fn text_to_value(&mut self, id: u32, text: &str) -> Option<f64> {
        let ext = self.ext.params?;
        let text = CString::new(text.trim()).ok()?;
        ext.text_to_value(&self.instance.plugin_handle(), ClapId::from_raw(id)?, &text)
    }

    fn state(&mut self) -> Result<Vec<u8>, String> {
        let ext = self.ext.state.ok_or("The plugin doesn't save its state")?;
        let mut data = Vec::new();
        ext.save(&self.instance.plugin_handle(), &mut data).map_err(|_| "The plugin couldn't save its state")?;
        Ok(data)
    }

    fn set_state(&mut self, data: &[u8]) -> Result<(), String> {
        let ext = self.ext.state.ok_or("The plugin doesn't load a state")?;
        ext.load(&self.instance.plugin_handle(), &mut &data[..]).map_err(|_| "The plugin couldn't load that state")?;
        self.pending.clear();
        Ok(())
    }

    /// CLAP presets (preset-discovery) aren't listed yet.
    fn programs(&mut self) -> Vec<String> {
        Vec::new()
    }

    fn load_program(&mut self, _index: u32) -> Result<(), String> {
        Err("This CLAP plugin has no factory presets the app can load".into())
    }

    fn has_editor(&mut self) -> bool {
        let (Some(gui), Some(api_type)) = (self.ext.gui, GuiApiType::default_for_current_platform()) else { return false };
        gui.is_api_supported(&self.instance.plugin_handle(), GuiConfiguration { api_type, is_floating: false })
    }

    fn open_editor(&mut self, parent: ParentWindow) -> Result<(u32, u32), String> {
        let gui = self.ext.gui.ok_or("The plugin has no editor")?;
        self.close_editor();
        // SAFETY: the host keeps the parent view or window alive while the editor is open.
        let window = unsafe {
            match parent {
                ParentWindow::Cocoa(view) => Window::from_cocoa_nsview(view),
                ParentWindow::Win32(hwnd) => Window::from_win32_hwnd(hwnd),
                ParentWindow::X11(id) => Window::from_x11_handle(id as _),
            }
        };
        let config = GuiConfiguration { api_type: window.api_type(), is_floating: false };
        let plugin = self.instance.plugin_handle();
        if !gui.is_api_supported(&plugin, config) {
            return Err("The plugin's editor can't be embedded here".into());
        }
        gui.create(&plugin, config).map_err(|e| e.to_string())?;
        let shown = unsafe { gui.set_parent(&plugin, window) }.and_then(|()| {
            let size = gui.get_size(&plugin).unwrap_or(GuiSize { width: 640, height: 480 });
            gui.show(&plugin).map(|()| size)
        });
        match shown {
            Ok(size) => {
                self.editor_open = true;
                Ok((size.width, size.height))
            }
            Err(e) => {
                gui.destroy(&plugin);
                Err(e.to_string())
            }
        }
    }

    fn resize_editor(&mut self, width: u32, height: u32) -> Option<(u32, u32)> {
        let gui = self.ext.gui.filter(|_| self.editor_open)?;
        let plugin = self.instance.plugin_handle();
        if !gui.can_resize(&plugin) {
            return gui.get_size(&plugin).map(|s| (s.width, s.height));
        }
        let wanted = GuiSize { width, height };
        let size = gui.adjust_size(&plugin, wanted).unwrap_or(wanted);
        gui.set_size(&plugin, size).ok()?;
        Some((size.width, size.height))
    }

    fn close_editor(&mut self) {
        let Some(gui) = self.ext.gui.filter(|_| self.editor_open) else { return };
        let plugin = self.instance.plugin_handle();
        let _ = gui.hide(&plugin);
        gui.destroy(&plugin);
        self.editor_open = false;
    }

    fn idle(&mut self) {
        if Inbox::take(&self.inbox.callback) {
            self.instance.call_on_main_thread_callback();
        }
        self.drain_audio();
        if self.active.is_none() && Inbox::take(&self.inbox.flush) {
            self.flush(&[]);
        }
        self.fire_timers();
        #[cfg(target_os = "linux")]
        self.fire_fds();
    }

    fn take_notices(&mut self) -> Vec<Notice> {
        self.drain_audio();
        let inbox = self.inbox.clone();
        let flags = [
            (&inbox.params, Notice::ParamsChanged),
            (&inbox.latency, Notice::LatencyChanged),
            (&inbox.restart, Notice::RestartRequested),
            (&inbox.callback_notice, Notice::CallbackRequested),
            (&inbox.dirty, Notice::Dirty),
        ];
        for (flag, notice) in flags {
            if Inbox::take(flag) {
                self.notices.push(notice);
            }
        }
        let resize = inbox.resize.swap(0, Ordering::AcqRel);
        if resize != 0 {
            let size = GuiSize::unpack_from_u64(resize);
            self.notices.push(Notice::ResizeEditor { width: size.width, height: size.height });
        }
        std::mem::take(&mut self.notices)
    }
}

impl Drop for ClapBackend {
    fn drop(&mut self) {
        self.close_editor();
        self.reclaim();
    }
}
