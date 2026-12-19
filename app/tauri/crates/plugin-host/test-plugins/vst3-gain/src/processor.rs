//! The audio half: buses (mono or stereo), the gain, mode and delay, its state, and a message to
//! the controller with its latency when it's activated.

use crate::controller::GainController;
use crate::model::{self, Values, CRASH, GAIN, LATENCY, MODE};
use crate::{read_stream, write_stream};
use std::ffi::c_void;
use std::sync::Mutex;
use vst3::Steinberg::Vst::*;
use vst3::Steinberg::*;
use vst3::{uid, Class, ComPtr, ComRef};

pub struct GainProcessor {
    values: Values,
    /// Channels of the (one) input and output bus: 1 or 2.
    channels: Mutex<i32>,
    dsp: Mutex<Dsp>,
    host: Mutex<Option<ComPtr<IHostApplication>>>,
    peer: Mutex<Option<ComPtr<IConnectionPoint>>>,
}

/// A delay line per channel, as long as the latency was at activation.
#[derive(Default)]
struct Dsp {
    delays: [Vec<f32>; 2],
    positions: [usize; 2],
}

impl Dsp {
    fn tick(&mut self, channel: usize, x: f32) -> f32 {
        let line = &mut self.delays[channel];
        if line.is_empty() {
            return x;
        }
        let position = &mut self.positions[channel];
        let out = std::mem::replace(&mut line[*position], x);
        *position = (*position + 1) % line.len();
        out
    }
}

impl Class for GainProcessor {
    type Interfaces = (IComponent, IAudioProcessor, IProcessContextRequirements, IConnectionPoint);
}

impl GainProcessor {
    pub const CID: TUID = uid(0x43485542, 0x56535433, 0x50524F43, 0x45535352);

    pub fn new() -> GainProcessor {
        GainProcessor { values: Values::new(), channels: Mutex::new(2), dsp: Mutex::default(), host: Mutex::new(None), peer: Mutex::new(None) }
    }

    fn channels(&self) -> i32 {
        *self.channels.lock().unwrap()
    }

    fn arrangement(&self) -> SpeakerArrangement {
        if self.channels() == 1 {
            SpeakerArr::kMono
        } else {
            SpeakerArr::kStereo
        }
    }

    /// Tells the controller the latency it runs with (an IMessage the host makes).
    unsafe fn tell_latency(&self) {
        let (Some(host), Some(peer)) = (self.host.lock().unwrap().clone(), self.peer.lock().unwrap().clone()) else { return };
        let (mut cid, mut iid) = (IMessage_iid, IMessage_iid);
        let mut object: *mut c_void = std::ptr::null_mut();
        if host.createInstance(&mut cid, &mut iid, &mut object) != kResultOk {
            return;
        }
        let Some(message) = ComPtr::from_raw(object as *mut IMessage) else { return };
        message.setMessageID(GainController::LATENCY_MESSAGE.as_ptr());
        if let Some(attributes) = ComRef::from_raw(message.getAttributes()) {
            attributes.setInt(c"samples".as_ptr(), self.values.plain(LATENCY) as int64);
        }
        peer.notify(message.as_ptr());
    }

    /// The last value of each parameter change in the block.
    unsafe fn take_changes(&self, changes: *mut IParameterChanges) {
        let Some(changes) = ComRef::from_raw(changes) else { return };
        for index in 0..changes.getParameterCount() {
            let Some(queue) = ComRef::from_raw(changes.getParameterData(index)) else { continue };
            let points = queue.getPointCount();
            let (mut offset, mut value) = (0, 0.0);
            if points > 0 && queue.getPoint(points - 1, &mut offset, &mut value) == kResultTrue {
                self.values.set(queue.getParameterId(), value);
            }
        }
    }
}

impl IPluginBaseTrait for GainProcessor {
    unsafe fn initialize(&self, context: *mut FUnknown) -> tresult {
        *self.host.lock().unwrap() = ComRef::from_raw(context).and_then(|c| c.cast::<IHostApplication>());
        kResultOk
    }

    unsafe fn terminate(&self) -> tresult {
        *self.host.lock().unwrap() = None;
        kResultOk
    }
}

impl IComponentTrait for GainProcessor {
    unsafe fn getControllerClassId(&self, class_id: *mut TUID) -> tresult {
        *class_id = GainController::CID;
        kResultOk
    }

    unsafe fn setIoMode(&self, _mode: IoMode) -> tresult {
        kResultOk
    }

    unsafe fn getBusCount(&self, media_type: MediaType, _dir: BusDirection) -> i32 {
        (media_type == MediaTypes_::kAudio as MediaType) as i32
    }

    unsafe fn getBusInfo(&self, media_type: MediaType, dir: BusDirection, index: i32, bus: *mut BusInfo) -> tresult {
        if media_type != MediaTypes_::kAudio as MediaType || index != 0 {
            return kInvalidArgument;
        }
        let bus = &mut *bus;
        bus.mediaType = media_type;
        bus.direction = dir;
        bus.channelCount = self.channels();
        let name = if dir == BusDirections_::kInput as BusDirection { "Input" } else { "Output" };
        crate::copy_wstring(name, &mut bus.name);
        bus.busType = BusTypes_::kMain as BusType;
        bus.flags = BusInfo_::BusFlags_::kDefaultActive as uint32;
        kResultOk
    }

    unsafe fn getRoutingInfo(&self, _in_info: *mut RoutingInfo, _out_info: *mut RoutingInfo) -> tresult {
        kNotImplemented
    }

    unsafe fn activateBus(&self, _media_type: MediaType, _dir: BusDirection, _index: i32, _state: TBool) -> tresult {
        kResultOk
    }

    unsafe fn setActive(&self, state: TBool) -> tresult {
        if state != 0 {
            let latency = self.values.plain(LATENCY) as usize;
            *self.dsp.lock().unwrap() = Dsp { delays: [vec![0.0; latency], vec![0.0; latency]], positions: [0; 2] };
            self.tell_latency();
        }
        kResultOk
    }

    unsafe fn setState(&self, state: *mut IBStream) -> tresult {
        match read_stream(state, model::STATE_SIZE) {
            Some(data) if self.values.load(&data) => kResultOk,
            _ => kResultFalse,
        }
    }

    unsafe fn getState(&self, state: *mut IBStream) -> tresult {
        write_stream(state, &self.values.save())
    }
}

impl IAudioProcessorTrait for GainProcessor {
    unsafe fn setBusArrangements(&self, inputs: *mut SpeakerArrangement, num_ins: i32, outputs: *mut SpeakerArrangement, num_outs: i32) -> tresult {
        if num_ins != 1 || num_outs != 1 || *inputs != *outputs {
            return kResultFalse;
        }
        let channels = match *inputs {
            SpeakerArr::kMono => 1,
            SpeakerArr::kStereo => 2,
            _ => return kResultFalse,
        };
        *self.channels.lock().unwrap() = channels;
        kResultTrue
    }

    unsafe fn getBusArrangement(&self, _dir: BusDirection, index: i32, arrangement: *mut SpeakerArrangement) -> tresult {
        if index != 0 {
            return kInvalidArgument;
        }
        *arrangement = self.arrangement();
        kResultOk
    }

    unsafe fn canProcessSampleSize(&self, size: i32) -> tresult {
        match size as SymbolicSampleSizes {
            SymbolicSampleSizes_::kSample32 => kResultOk,
            _ => kNotImplemented,
        }
    }

    unsafe fn getLatencySamples(&self) -> u32 {
        self.values.plain(LATENCY) as u32
    }

    unsafe fn setupProcessing(&self, _setup: *mut ProcessSetup) -> tresult {
        kResultOk
    }

    unsafe fn setProcessing(&self, _state: TBool) -> tresult {
        kResultOk
    }

    unsafe fn process(&self, data: *mut ProcessData) -> tresult {
        let data = &*data;
        self.take_changes(data.inputParameterChanges);
        if self.values.plain(CRASH) >= 0.5 {
            std::process::abort();
        }
        let frames = data.numSamples.max(0) as usize;
        if frames == 0 || data.numInputs < 1 || data.numOutputs < 1 {
            return kResultOk;
        }
        let (input, output) = (&*data.inputs, &*data.outputs);
        let channels = input.numChannels.min(output.numChannels).clamp(0, 2) as usize;
        let ins = std::slice::from_raw_parts(input.__field0.channelBuffers32, channels);
        let outs = std::slice::from_raw_parts(output.__field0.channelBuffers32, channels);
        let gain = 10f32.powf(self.values.plain(GAIN) as f32 / 20.0);
        let mode = self.values.plain(MODE) as u32;
        let Ok(mut dsp) = self.dsp.try_lock() else { return kResultOk };
        for channel in 0..channels {
            let input = std::slice::from_raw_parts(ins[channel], frames);
            let output = std::slice::from_raw_parts_mut(outs[channel], frames);
            for (i, o) in input.iter().zip(output) {
                *o = dsp.tick(channel, shape(mode, i * gain));
            }
        }
        kResultOk
    }

    unsafe fn getTailSamples(&self) -> u32 {
        0
    }
}

fn shape(mode: u32, x: f32) -> f32 {
    match mode {
        1 => x.tanh(),
        2 => (2.0 * x).tanh(),
        _ => x,
    }
}

impl IProcessContextRequirementsTrait for GainProcessor {
    unsafe fn getProcessContextRequirements(&self) -> u32 {
        0
    }
}

impl IConnectionPointTrait for GainProcessor {
    unsafe fn connect(&self, other: *mut IConnectionPoint) -> tresult {
        *self.peer.lock().unwrap() = ComRef::from_raw(other).map(|p| p.to_com_ptr());
        kResultOk
    }

    unsafe fn disconnect(&self, _other: *mut IConnectionPoint) -> tresult {
        *self.peer.lock().unwrap() = None;
        kResultOk
    }

    unsafe fn notify(&self, _message: *mut IMessage) -> tresult {
        kResultFalse
    }
}
