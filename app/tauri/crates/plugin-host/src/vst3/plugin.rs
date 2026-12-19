//! A loaded VST3 plugin: its component (audio processor) and edit controller, set up the way the
//! VST 3 SDK's hosting guide says, as a `Backend`; and its audio side as an `AudioProcess`.

use super::com::{copy_wide, wide_to_string, ComponentHandler, EventList, Feedback, HostApplication, MemoryStream, ParamChanges, PlugFrame};
use super::module::{ClassInfo, Module};
use super::{describe, preset, uid_string};
use crate::backend::{AudioProcess, Backend, Notice, ParamChange, ParentWindow};
use plugin_protocol::protocol::{ParamDesc, PluginDescription};
use std::collections::HashMap;
use std::ffi::c_void;
use std::sync::{Arc, Mutex};
use vst3::Steinberg::Vst::*;
use vst3::Steinberg::*;
use vst3::{ComPtr, ComWrapper, Interface};

/// Parameter changes in flight between the main thread and the audio thread.
const RING: usize = 4096;
/// Stepped parameters with at most this many values list each one's text.
const MAX_CHOICES: i32 = 64;

/// How the plugin's audio buses are used for the slot.
#[derive(Debug, Clone, Default)]
struct Buses {
    /// Channels of each input and output bus, as set up.
    inputs: Vec<usize>,
    outputs: Vec<usize>,
    main_in: Option<usize>,
    main_out: usize,
}

pub struct Vst3Plugin {
    _module: Module,
    description: PluginDescription,
    class_id: String,
    component: ComPtr<IComponent>,
    processor: ComPtr<IAudioProcessor>,
    controller: Option<ComPtr<IEditController>>,
    connections: Option<(ComPtr<IConnectionPoint>, ComPtr<IConnectionPoint>)>,
    _host: ComWrapper<HostApplication>,
    _handler: ComWrapper<ComponentHandler>,
    feedback: Arc<Feedback>,
    /// The audio side's ends of the rings while it isn't active.
    idle_rings: Option<(rtrb::Consumer<ParamChange>, rtrb::Producer<ParamChange>)>,
    from_audio: rtrb::Consumer<ParamChange>,
    buses: Buses,
    channels: usize,
    flags: HashMap<u32, i32>,
    view: Option<ComPtr<IPlugView>>,
    frame: Option<ComWrapper<PlugFrame>>,
    editor_checked: Option<bool>,
}

fn ok(result: tresult) -> bool {
    result == kResultOk
}

fn channel_count(arrangement: SpeakerArrangement) -> usize {
    arrangement.count_ones() as usize
}

impl Vst3Plugin {
    pub fn load(module: Module, class: &ClassInfo, path: &str, channels: usize) -> Result<Self, String> {
        let factory = module.factory().clone();
        let host = ComWrapper::new(HostApplication);
        let host_context = host.to_com_ptr::<FUnknown>().ok_or("host context")?;
        let create = |cid: &TUID, iid: &[u8; 16]| -> Option<*mut c_void> {
            let mut object = std::ptr::null_mut();
            let result = unsafe { factory.createInstance(cid.as_ptr(), iid.as_ptr() as FIDString, &mut object) };
            (ok(result) && !object.is_null()).then_some(object)
        };

        let component = create(&class.cid, &IComponent::IID).and_then(|o| unsafe { ComPtr::from_raw(o as *mut IComponent) }).ok_or("it wouldn't create its audio component")?;
        if !ok(unsafe { component.initialize(host_context.as_ptr()) }) {
            return Err("its audio component wouldn't initialize".into());
        }
        let processor = component.cast::<IAudioProcessor>().ok_or("it has no audio processor")?;
        if !ok(unsafe { processor.canProcessSampleSize(SymbolicSampleSizes_::kSample32 as int32) }) {
            return Err("it can't process 32-bit audio".into());
        }

        // The controller: the component itself, or a separate class it names.
        let mut controller = component.cast::<IEditController>();
        let mut separate = false;
        if controller.is_none() {
            let mut cid: TUID = [0; 16];
            if ok(unsafe { component.getControllerClassId(&mut cid) }) {
                controller = create(&cid, &IEditController::IID).and_then(|o| unsafe { ComPtr::from_raw(o as *mut IEditController) });
                if let Some(c) = &controller {
                    if !ok(unsafe { c.initialize(host_context.as_ptr()) }) {
                        controller = None;
                    }
                }
                separate = controller.is_some();
            }
        }
        let mut connections = None;
        if let (true, Some(c)) = (separate, &controller) {
            if let (Some(a), Some(b)) = (component.cast::<IConnectionPoint>(), c.cast::<IConnectionPoint>()) {
                unsafe {
                    a.connect(b.as_ptr());
                    b.connect(a.as_ptr());
                }
                connections = Some((a, b));
            }
        }

        let (to_audio, from_main) = rtrb::RingBuffer::new(RING);
        let (to_main, from_audio) = rtrb::RingBuffer::new(RING);
        let feedback = Arc::new(Feedback { notices: Mutex::new(Vec::new()), to_audio: Mutex::new(to_audio) });
        let handler = ComWrapper::new(ComponentHandler { feedback: feedback.clone() });
        if let Some(c) = &controller {
            // The controller starts from the component's state, then reports edits to us.
            let stream = MemoryStream::empty();
            let stream_ptr = stream.to_com_ptr::<IBStream>().ok_or("stream")?;
            if ok(unsafe { component.getState(stream_ptr.as_ptr()) }) {
                let synced = MemoryStream::with(&stream.bytes());
                if let Some(p) = synced.to_com_ptr::<IBStream>() {
                    unsafe { c.setComponentState(p.as_ptr()) };
                }
            }
            if let Some(h) = handler.to_com_ptr::<IComponentHandler>() {
                unsafe { c.setComponentHandler(h.as_ptr()) };
            }
        }

        let mut description = describe(class, &module.vendor());
        description.path = path.to_owned();
        let mut plugin = Self {
            _module: module,
            description,
            class_id: uid_string(&class.cid),
            component,
            processor,
            controller,
            connections,
            _host: host,
            _handler: handler,
            feedback,
            idle_rings: Some((from_main, to_main)),
            from_audio,
            buses: Buses::default(),
            channels: channels.max(1),
            flags: HashMap::new(),
            view: None,
            frame: None,
            editor_checked: None,
        };
        plugin.set_up_buses()?;
        plugin.flags = plugin.infos().into_iter().map(|i| (i.id, i.flags)).collect();
        Ok(plugin)
    }

    /// The main buses as mono or stereo to suit the slot; side chains and other buses as the plugin
    /// has them, but off.
    fn set_up_buses(&mut self) -> Result<(), String> {
        let audio = MediaTypes_::kAudio as MediaType;
        let (input, output) = (BusDirections_::kInput as BusDirection, BusDirections_::kOutput as BusDirection);
        let bus_types = |direction| -> Vec<BusType> {
            let count = unsafe { self.component.getBusCount(audio, direction) }.max(0);
            (0..count)
                .map(|i| {
                    let mut info: BusInfo = unsafe { std::mem::zeroed() };
                    unsafe { self.component.getBusInfo(audio, direction, i, &mut info) };
                    info.busType
                })
                .collect()
        };
        let (in_types, out_types) = (bus_types(input), bus_types(output));
        if out_types.is_empty() {
            return Err("it has no audio output".into());
        }
        let main_in = in_types.iter().position(|&t| t == BusTypes_::kMain as BusType).or((!in_types.is_empty()).then_some(0));
        let main_out = out_types.iter().position(|&t| t == BusTypes_::kMain as BusType).unwrap_or(0);
        let current = |direction, count: usize| -> Vec<SpeakerArrangement> {
            (0..count)
                .map(|i| {
                    let mut arrangement: SpeakerArrangement = 0;
                    unsafe { self.processor.getBusArrangement(direction, i as int32, &mut arrangement) };
                    arrangement
                })
                .collect()
        };
        let wanted = if self.channels == 1 { [SpeakerArr::kMono, SpeakerArr::kStereo] } else { [SpeakerArr::kStereo, SpeakerArr::kMono] };
        for arrangement in wanted {
            let mut ins = current(input, in_types.len());
            let mut outs = current(output, out_types.len());
            if let Some(m) = main_in {
                ins[m] = arrangement;
            }
            outs[main_out] = arrangement;
            let result = unsafe { self.processor.setBusArrangements(ins.as_mut_ptr(), ins.len() as int32, outs.as_mut_ptr(), outs.len() as int32) };
            if result == kResultTrue {
                break;
            }
        }
        // Whatever it settled on.
        let ins = current(input, in_types.len());
        let outs = current(output, out_types.len());
        for (i, _) in in_types.iter().enumerate() {
            unsafe { self.component.activateBus(audio, input, i as int32, (Some(i) == main_in) as TBool) };
        }
        for (i, _) in out_types.iter().enumerate() {
            unsafe { self.component.activateBus(audio, output, i as int32, (i == main_out) as TBool) };
        }
        self.buses = Buses { inputs: ins.into_iter().map(channel_count).collect(), outputs: outs.into_iter().map(channel_count).collect(), main_in, main_out };
        if self.buses.outputs[main_out] == 0 {
            return Err("its main output has no channels".into());
        }
        Ok(())
    }

    fn infos(&self) -> Vec<ParameterInfo> {
        let Some(c) = &self.controller else { return Vec::new() };
        let count = unsafe { c.getParameterCount() }.max(0);
        (0..count)
            .filter_map(|i| {
                let mut info: ParameterInfo = unsafe { std::mem::zeroed() };
                ok(unsafe { c.getParameterInfo(i, &mut info) }).then_some(info)
            })
            .collect()
    }

    fn text_of(&self, id: u32, normalized: f64) -> String {
        let Some(c) = &self.controller else { return format!("{normalized:.3}") };
        let mut text: String128 = [0; 128];
        if ok(unsafe { c.getParamStringByValue(id, normalized, &mut text) }) {
            wide_to_string(&text)
        } else {
            format!("{normalized:.3}")
        }
    }

    fn describe_param(&self, info: &ParameterInfo, groups: &HashMap<i32, String>) -> ParamDesc {
        let c = self.controller.as_ref().expect("parameters come from the controller");
        let id = info.id;
        let plain = |n: f64| unsafe { c.normalizedParamToPlain(id, n) };
        let normalized = unsafe { c.getParamNormalized(id) };
        let steps = info.stepCount.max(0);
        let choices = if (1..=MAX_CHOICES).contains(&steps) { (0..=steps).map(|k| self.text_of(id, k as f64 / steps as f64)).collect() } else { Vec::new() };
        let flags = info.flags;
        use ParameterInfo_::ParameterFlags_::*;
        ParamDesc {
            id,
            name: wide_to_string(&info.title),
            unit: wide_to_string(&info.units),
            group: groups.get(&info.unitId).cloned().unwrap_or_default(),
            min: plain(0.0),
            max: plain(1.0),
            default: plain(info.defaultNormalizedValue),
            value: plain(normalized),
            text: self.text_of(id, normalized),
            steps: steps as u32,
            choices,
            read_only: flags & kIsReadOnly != 0,
            hidden: flags & kIsHidden != 0,
            bypass: flags & kIsBypass != 0,
        }
    }

    /// The plugin's units (parameter groups) by id, named with their parents ("EQ / Band 2").
    fn groups(&self) -> HashMap<i32, String> {
        let Some(units) = self.controller.as_ref().and_then(|c| c.cast::<IUnitInfo>()) else { return HashMap::new() };
        let count = unsafe { units.getUnitCount() }.max(0);
        let mut raw = HashMap::new();
        for i in 0..count {
            let mut info: UnitInfo = unsafe { std::mem::zeroed() };
            if ok(unsafe { units.getUnitInfo(i, &mut info) }) {
                raw.insert(info.id, (info.parentUnitId, wide_to_string(&info.name)));
            }
        }
        raw.keys()
            .map(|&id| {
                let mut names = Vec::new();
                let mut at = id;
                while let Some((parent, name)) = raw.get(&at) {
                    if at == kRootUnitId || names.len() > 8 {
                        break;
                    }
                    names.push(name.clone());
                    at = *parent;
                }
                names.reverse();
                (id, names.join(" / "))
            })
            .collect()
    }

    fn normalized(&self, id: u32, plain: f64) -> Result<f64, String> {
        let c = self.controller.as_ref().ok_or("This plugin has no parameters")?;
        let info = self.infos().into_iter().find(|i| i.id == id).ok_or_else(|| format!("No parameter {id}"))?;
        let mut normalized = unsafe { c.plainParamToNormalized(id, plain) };
        if !normalized.is_finite() {
            return Err(format!("{plain} isn't a value for parameter {id}"));
        }
        normalized = normalized.clamp(0.0, 1.0);
        if info.stepCount > 0 {
            let steps = info.stepCount as f64;
            normalized = (normalized * steps).round() / steps;
        }
        Ok(normalized)
    }

    fn set_normalized(&mut self, id: u32, normalized: f64) -> Result<(), String> {
        if let Some(c) = &self.controller {
            unsafe { c.setParamNormalized(id, normalized) };
        }
        if self.feedback.send_to_audio(ParamChange { id, value: normalized }) {
            Ok(())
        } else {
            Err("Too many changes at once; try again".into())
        }
    }

    /// The parameter that picks a factory preset, and the preset list it picks from.
    fn program_list(&self) -> Option<(u32, Vec<String>)> {
        let c = self.controller.as_ref()?;
        let units = c.cast::<IUnitInfo>()?;
        let info = self.infos().into_iter().find(|i| i.flags & ParameterInfo_::ParameterFlags_::kIsProgramChange != 0)?;
        let mut list_id = kNoProgramListId;
        let count = unsafe { units.getUnitCount() }.max(0);
        for i in 0..count {
            let mut unit: UnitInfo = unsafe { std::mem::zeroed() };
            if ok(unsafe { units.getUnitInfo(i, &mut unit) }) && unit.id == info.unitId {
                list_id = unit.programListId;
            }
        }
        let lists = unsafe { units.getProgramListCount() }.max(0);
        for i in 0..lists {
            let mut list: ProgramListInfo = unsafe { std::mem::zeroed() };
            if !ok(unsafe { units.getProgramListInfo(i, &mut list) }) {
                continue;
            }
            if list_id != kNoProgramListId && list.id != list_id {
                continue;
            }
            let names = (0..list.programCount.max(0))
                .map(|p| {
                    let mut name: String128 = [0; 128];
                    unsafe { units.getProgramName(list.id, p, &mut name) };
                    wide_to_string(&name)
                })
                .collect();
            return Some((info.id, names));
        }
        None
    }

    fn stream_state(&self, read: impl FnOnce(*mut IBStream) -> tresult) -> Option<Vec<u8>> {
        let stream = MemoryStream::empty();
        let pointer = stream.to_com_ptr::<IBStream>()?;
        ok(read(pointer.as_ptr())).then(|| stream.bytes())
    }

    fn with_stream(bytes: &[u8], write: impl FnOnce(*mut IBStream) -> tresult) -> bool {
        let stream = MemoryStream::with(bytes);
        stream.to_com_ptr::<IBStream>().is_some_and(|p| ok(write(p.as_ptr())))
    }
}

impl Backend for Vst3Plugin {
    fn description(&self) -> PluginDescription {
        self.description.clone()
    }

    fn layout(&self) -> String {
        let name = |n: usize| match n {
            0 => "no".to_string(),
            1 => "mono".to_string(),
            2 => "stereo".to_string(),
            n => format!("{n}-channel"),
        };
        let input = self.buses.main_in.map(|i| self.buses.inputs[i]).unwrap_or(0);
        format!("{} in, {} out", name(input), name(self.buses.outputs[self.buses.main_out]))
    }

    fn activate(&mut self, sample_rate: f64, max_block: u32) -> Result<Box<dyn AudioProcess>, String> {
        let (from_main, to_main) = self.idle_rings.take().ok_or("already active")?;
        let mut setup = ProcessSetup { processMode: ProcessModes_::kRealtime as int32, symbolicSampleSize: SymbolicSampleSizes_::kSample32 as int32, maxSamplesPerBlock: max_block as int32, sampleRate: sample_rate };
        if !ok(unsafe { self.processor.setupProcessing(&mut setup) }) {
            self.idle_rings = Some((from_main, to_main));
            return Err(format!("it refused {sample_rate} Hz with {max_block}-sample blocks"));
        }
        unsafe {
            self.component.setActive(1);
            self.processor.setProcessing(1);
        }
        Ok(Box::new(Vst3Audio::new(self.processor.clone(), &self.buses, self.channels, max_block as usize, sample_rate, from_main, to_main)))
    }

    fn deactivate(&mut self, audio: Box<dyn AudioProcess>) {
        unsafe {
            self.processor.setProcessing(0);
            self.component.setActive(0);
        }
        // Safe: only Vst3Plugin::activate makes the audio side handed back here.
        let audio = unsafe { Box::from_raw(Box::into_raw(audio) as *mut Vst3Audio) };
        self.idle_rings = Some(audio.into_rings());
    }

    fn latency(&mut self) -> u32 {
        unsafe { self.processor.getLatencySamples() }
    }

    fn params(&mut self) -> Vec<ParamDesc> {
        let groups = self.groups();
        self.infos().iter().map(|info| self.describe_param(info, &groups)).collect()
    }

    fn param(&mut self, id: u32) -> Option<ParamDesc> {
        let info = self.infos().into_iter().find(|i| i.id == id)?;
        Some(self.describe_param(&info, &self.groups()))
    }

    fn set_param(&mut self, id: u32, plain: f64) -> Result<(), String> {
        let normalized = self.normalized(id, plain)?;
        self.set_normalized(id, normalized)
    }

    fn text_to_value(&mut self, id: u32, text: &str) -> Option<f64> {
        let c = self.controller.as_ref()?;
        let mut wide: String128 = [0; 128];
        copy_wide(text, &mut wide);
        let mut normalized = 0.0;
        ok(unsafe { c.getParamValueByString(id, wide.as_mut_ptr(), &mut normalized) }).then(|| unsafe { c.normalizedParamToPlain(id, normalized) })
    }

    fn state(&mut self) -> Result<Vec<u8>, String> {
        let component = self.stream_state(|s| unsafe { self.component.getState(s) }).ok_or("it wouldn't give its state")?;
        let controller = self.controller.as_ref().and_then(|c| self.stream_state(|s| unsafe { c.getState(s) })).unwrap_or_default();
        Ok(preset::write(&self.class_id, &component, &controller))
    }

    fn set_state(&mut self, data: &[u8]) -> Result<(), String> {
        let state = preset::read(data)?;
        if !state.class_id.eq_ignore_ascii_case(&self.class_id) {
            return Err(format!("the preset is for another plugin (class {})", state.class_id));
        }
        if !Self::with_stream(&state.component, |s| unsafe { self.component.setState(s) }) {
            return Err("it refused the state".into());
        }
        if let Some(c) = &self.controller {
            Self::with_stream(&state.component, |s| unsafe { c.setComponentState(s) });
            if let Some(controller) = &state.controller {
                Self::with_stream(controller, |s| unsafe { c.setState(s) });
            }
        }
        self.feedback.notice(Notice::ParamsChanged);
        Ok(())
    }

    fn programs(&mut self) -> Vec<String> {
        self.program_list().map(|(_, names)| names).unwrap_or_default()
    }

    fn load_program(&mut self, index: u32) -> Result<(), String> {
        let (id, names) = self.program_list().ok_or("This plugin has no factory presets")?;
        if index as usize >= names.len() {
            return Err(format!("It has {} factory presets", names.len()));
        }
        let normalized = index as f64 / (names.len().max(2) - 1) as f64;
        self.set_normalized(id, normalized)?;
        self.feedback.notice(Notice::ParamsChanged);
        Ok(())
    }

    fn has_editor(&mut self) -> bool {
        if let Some(known) = self.editor_checked {
            return known;
        }
        let has = self.view.is_some()
            || self.controller.as_ref().is_some_and(|c| {
                let view = unsafe { ComPtr::from_raw(c.createView(c"editor".as_ptr())) };
                view.is_some_and(|v| ok(unsafe { v.isPlatformTypeSupported(platform_type()) }))
            });
        self.editor_checked = Some(has);
        has
    }

    fn open_editor(&mut self, parent: ParentWindow) -> Result<(u32, u32), String> {
        self.close_editor();
        let c = self.controller.as_ref().ok_or("This plugin has no window of its own")?;
        let view = unsafe { ComPtr::from_raw(c.createView(c"editor".as_ptr())) }.ok_or("This plugin has no window of its own")?;
        if !ok(unsafe { view.isPlatformTypeSupported(platform_type()) }) {
            return Err("Its window doesn't work on this system".into());
        }
        let frame = ComWrapper::new(PlugFrame { feedback: self.feedback.clone() });
        if let Some(f) = frame.to_com_ptr::<IPlugFrame>() {
            unsafe { view.setFrame(f.as_ptr()) };
        }
        let handle = match parent {
            ParentWindow::Cocoa(p) | ParentWindow::Win32(p) => p,
            ParentWindow::X11(id) => id as usize as *mut c_void,
        };
        if !ok(unsafe { view.attached(handle, platform_type()) }) {
            unsafe { view.setFrame(std::ptr::null_mut()) };
            return Err("Its window wouldn't open".into());
        }
        let mut rect = ViewRect { left: 0, top: 0, right: 400, bottom: 300 };
        unsafe { view.getSize(&mut rect) };
        self.view = Some(view);
        self.frame = Some(frame);
        Ok(((rect.right - rect.left).max(1) as u32, (rect.bottom - rect.top).max(1) as u32))
    }

    fn close_editor(&mut self) {
        if let Some(view) = self.view.take() {
            unsafe {
                view.removed();
                view.setFrame(std::ptr::null_mut());
            }
        }
        self.frame = None;
    }

    fn idle(&mut self) {
        #[cfg(target_os = "linux")]
        super::runloop::dispatch();
        // What the processor changed by itself goes to the controller (and the plugin's window).
        while let Ok(change) = self.from_audio.pop() {
            if let Some(c) = &self.controller {
                unsafe { c.setParamNormalized(change.id, change.value) };
            }
            let read_only = self.flags.get(&change.id).is_some_and(|f| f & ParameterInfo_::ParameterFlags_::kIsReadOnly != 0);
            if !read_only {
                self.feedback.notice(Notice::ParamChanged { id: change.id });
            }
        }
    }

    fn take_notices(&mut self) -> Vec<Notice> {
        std::mem::take(&mut *self.feedback.notices.lock().unwrap_or_else(|p| p.into_inner()))
    }
}

impl Drop for Vst3Plugin {
    fn drop(&mut self) {
        self.close_editor();
        unsafe {
            if let Some((a, b)) = self.connections.take() {
                a.disconnect(b.as_ptr());
                b.disconnect(a.as_ptr());
            }
            if let Some(c) = self.controller.take() {
                c.setComponentHandler(std::ptr::null_mut());
                if c.cast::<IComponent>().is_none() {
                    c.terminate();
                }
            }
            self.component.terminate();
        }
        #[cfg(target_os = "linux")]
        super::runloop::clear();
    }
}

fn platform_type() -> FIDString {
    if cfg!(target_os = "macos") {
        kPlatformTypeNSView
    } else if cfg!(windows) {
        kPlatformTypeHWND
    } else {
        kPlatformTypeX11EmbedWindowID
    }
}

// ---------- the audio side ----------

/// Buffers for one bus: its channels' samples and the pointers VST3 reads them through.
struct BusBuffers {
    samples: Vec<Vec<f32>>,
    pointers: Vec<*mut f32>,
}

impl BusBuffers {
    fn new(channels: usize, frames: usize) -> Self {
        let mut samples: Vec<Vec<f32>> = (0..channels).map(|_| vec![0.0; frames]).collect();
        let pointers = samples.iter_mut().map(|s| s.as_mut_ptr()).collect();
        Self { samples, pointers }
    }
}

pub struct Vst3Audio {
    processor: ComPtr<IAudioProcessor>,
    from_main: rtrb::Consumer<ParamChange>,
    to_main: rtrb::Producer<ParamChange>,
    input_changes: ComWrapper<ParamChanges>,
    output_changes: ComWrapper<ParamChanges>,
    events: ComWrapper<EventList>,
    context: Box<ProcessContext>,
    inputs: Vec<BusBuffers>,
    outputs: Vec<BusBuffers>,
    input_buses: Vec<AudioBusBuffers>,
    output_buses: Vec<AudioBusBuffers>,
    main_in: Option<usize>,
    main_out: usize,
    /// Frames each buffer holds (the activated maximum block).
    capacity: usize,
}

// The COM objects inside are only used on the thread that holds the audio side.
unsafe impl Send for Vst3Audio {}

impl Vst3Audio {
    fn new(processor: ComPtr<IAudioProcessor>, buses: &Buses, _channels: usize, frames: usize, sample_rate: f64, from_main: rtrb::Consumer<ParamChange>, to_main: rtrb::Producer<ParamChange>) -> Self {
        let inputs: Vec<BusBuffers> = buses.inputs.iter().map(|&c| BusBuffers::new(c, frames)).collect();
        let outputs: Vec<BusBuffers> = buses.outputs.iter().map(|&c| BusBuffers::new(c, frames)).collect();
        let mut context: Box<ProcessContext> = Box::new(unsafe { std::mem::zeroed() });
        context.sampleRate = sample_rate;
        context.tempo = 120.0;
        context.timeSigNumerator = 4;
        context.timeSigDenominator = 4;
        // i32 on Windows, u32 elsewhere.
        #[allow(clippy::unnecessary_cast)]
        let flags = (ProcessContext_::StatesAndFlags_::kTempoValid | ProcessContext_::StatesAndFlags_::kTimeSigValid) as u32;
        context.state = flags;
        let mut audio = Self {
            processor,
            from_main,
            to_main,
            input_changes: ParamChanges::new(),
            output_changes: ParamChanges::new(),
            events: ComWrapper::new(EventList),
            context,
            input_buses: Vec::new(),
            output_buses: Vec::new(),
            inputs,
            outputs,
            main_in: buses.main_in,
            main_out: buses.main_out,
            capacity: frames,
        };
        audio.input_buses = audio.inputs.iter_mut().map(bus_buffers).collect();
        audio.output_buses = audio.outputs.iter_mut().map(bus_buffers).collect();
        audio
    }

    fn into_rings(self) -> (rtrb::Consumer<ParamChange>, rtrb::Producer<ParamChange>) {
        (self.from_main, self.to_main)
    }
}

fn bus_buffers(bus: &mut BusBuffers) -> AudioBusBuffers {
    AudioBusBuffers { numChannels: bus.samples.len() as int32, silenceFlags: 0, __field0: AudioBusBuffers__type0 { channelBuffers32: bus.pointers.as_mut_ptr() } }
}

impl AudioProcess for Vst3Audio {
    fn process(&mut self, inputs: &[&[f32]], outputs: &mut [&mut [f32]], frames: usize) {
        // Never more than the buffers hold (the host splits longer blocks).
        let frames = frames.min(self.capacity);
        self.input_changes.clear();
        self.output_changes.clear();
        while let Ok(change) = self.from_main.pop() {
            self.input_changes.add(change.id, change.value);
        }

        for (b, bus) in self.inputs.iter_mut().enumerate() {
            let main = Some(b) == self.main_in;
            let width = bus.samples.len();
            for (c, channel) in bus.samples.iter_mut().enumerate() {
                let channel = &mut channel[..frames];
                match (main, inputs.len()) {
                    (false, _) | (true, 0) => channel.fill(0.0),
                    // A mono bus from a stereo slot gets both sides.
                    (true, n) if width == 1 && n >= 2 => {
                        for (o, (l, r)) in channel.iter_mut().zip(inputs[0].iter().zip(inputs[1].iter())) {
                            *o = 0.5 * (l + r);
                        }
                    }
                    (true, n) => channel.copy_from_slice(&inputs[c.min(n - 1)][..frames]),
                }
            }
        }

        let in_changes = self.input_changes.as_com_ref::<IParameterChanges>().map_or(std::ptr::null_mut(), |r| r.as_ptr());
        let out_changes = self.output_changes.as_com_ref::<IParameterChanges>().map_or(std::ptr::null_mut(), |r| r.as_ptr());
        let events = self.events.as_com_ref::<IEventList>().map_or(std::ptr::null_mut(), |r| r.as_ptr());
        let mut data = ProcessData {
            processMode: ProcessModes_::kRealtime as int32,
            symbolicSampleSize: SymbolicSampleSizes_::kSample32 as int32,
            numSamples: frames as int32,
            numInputs: self.input_buses.len() as int32,
            numOutputs: self.output_buses.len() as int32,
            inputs: if self.input_buses.is_empty() { std::ptr::null_mut() } else { self.input_buses.as_mut_ptr() },
            outputs: self.output_buses.as_mut_ptr(),
            inputParameterChanges: in_changes,
            outputParameterChanges: out_changes,
            inputEvents: events,
            outputEvents: std::ptr::null_mut(),
            processContext: &mut *self.context,
        };
        for bus in self.output_buses.iter_mut() {
            bus.silenceFlags = 0;
        }
        unsafe { self.processor.process(&mut data) };
        self.context.projectTimeSamples += frames as i64;
        self.context.continousTimeSamples += frames as i64;

        let out = &self.outputs[self.main_out].samples;
        let width = out.len();
        let slot = outputs.len();
        for (c, channel) in outputs.iter_mut().enumerate() {
            let channel = &mut channel[..frames];
            if slot == 1 && width >= 2 {
                for (o, (l, r)) in channel.iter_mut().zip(out[0][..frames].iter().zip(out[1][..frames].iter())) {
                    *o = 0.5 * (l + r);
                }
            } else {
                channel.copy_from_slice(&out[c % width][..frames]);
            }
        }

        let to_main = &mut self.to_main;
        self.output_changes.each_last(|id, value| {
            let _ = to_main.push(ParamChange { id, value });
        });
    }
}
