//! The edit controller: parameters (plain ↔ normalized, text both ways), the units and program
//! list (IUnitInfo), restarts for latency and program changes, and the processor's messages.

use crate::model::{self, Values, LATENCY, PROGRAM, PROGRAMS, PROGRAM_LIST};
use crate::{copy_wstring, read_stream, read_wstring, write_stream};
use std::ffi::{c_char, CStr};
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::Mutex;
use vst3::Steinberg::Vst::*;
use vst3::Steinberg::*;
use vst3::{uid, Class, ComPtr, ComRef};

pub struct GainController {
    values: Values,
    handler: Mutex<Option<ComPtr<IComponentHandler>>>,
    peer: Mutex<Option<ComPtr<IConnectionPoint>>>,
    /// The latency the processor said it runs with (its message), -1 before any.
    processor_latency: AtomicI64,
}

const CONTROLLER_STATE: &[u8; 4] = b"AIMC";

/// The units: id, parent, name, program list.
const UNITS: [(i32, i32, &str, i32); 3] = [
    (model::ROOT_UNIT, kNoParentUnitId, "Root", PROGRAM_LIST),
    (model::MAIN_UNIT, model::ROOT_UNIT, "Main", kNoProgramListId),
    (model::TEST_UNIT, model::ROOT_UNIT, "Test", kNoProgramListId),
];

impl Class for GainController {
    type Interfaces = (IEditController, IUnitInfo, IConnectionPoint);
}

impl GainController {
    pub const CID: TUID = uid(0x43485542, 0x56535433, 0x4354524C, 0x45535352);
    pub const LATENCY_MESSAGE: &'static CStr = c"churchhub.latency";

    pub fn new() -> GainController {
        GainController { values: Values::new(), handler: Mutex::new(None), peer: Mutex::new(None), processor_latency: AtomicI64::new(-1) }
    }

    fn restart(&self, flags: i32) {
        if let Some(handler) = self.handler.lock().unwrap().as_ref() {
            unsafe { handler.restartComponent(flags) };
        }
    }
}

impl IPluginBaseTrait for GainController {
    unsafe fn initialize(&self, _context: *mut FUnknown) -> tresult {
        kResultOk
    }

    unsafe fn terminate(&self) -> tresult {
        *self.handler.lock().unwrap() = None;
        kResultOk
    }
}

impl IEditControllerTrait for GainController {
    unsafe fn setComponentState(&self, state: *mut IBStream) -> tresult {
        match read_stream(state, model::STATE_SIZE) {
            Some(data) if self.values.load(&data) => kResultOk,
            _ => kResultFalse,
        }
    }

    unsafe fn setState(&self, state: *mut IBStream) -> tresult {
        match read_stream(state, CONTROLLER_STATE.len()) {
            Some(data) if data == CONTROLLER_STATE => kResultOk,
            _ => kResultFalse,
        }
    }

    unsafe fn getState(&self, state: *mut IBStream) -> tresult {
        write_stream(state, CONTROLLER_STATE)
    }

    unsafe fn getParameterCount(&self) -> i32 {
        model::COUNT as i32
    }

    unsafe fn getParameterInfo(&self, index: i32, info: *mut ParameterInfo) -> tresult {
        use ParameterInfo_::ParameterFlags_::*;
        let id = index as u32;
        let Some(def) = model::def(id) else { return kInvalidArgument };
        let info = &mut *info;
        info.id = id;
        copy_wstring(def.name, &mut info.title);
        copy_wstring(def.name, &mut info.shortTitle);
        copy_wstring(def.units, &mut info.units);
        info.stepCount = def.steps;
        info.defaultNormalizedValue = model::to_normalized(id, def.default);
        info.unitId = def.unit_id;
        info.flags = kCanAutomate;
        if id == model::MODE {
            info.flags |= kIsList;
        }
        if id == PROGRAM {
            info.flags |= kIsProgramChange | kIsList;
        }
        kResultOk
    }

    unsafe fn getParamStringByValue(&self, id: u32, normalized: f64, string: *mut String128) -> tresult {
        match model::text(id, model::to_plain(id, normalized)) {
            Some(text) => {
                copy_wstring(&text, &mut *string);
                kResultOk
            }
            None => kInvalidArgument,
        }
    }

    unsafe fn getParamValueByString(&self, id: u32, string: *mut TChar, normalized: *mut f64) -> tresult {
        match model::parse(id, &read_wstring(string)) {
            Some(plain) => {
                *normalized = model::to_normalized(id, plain);
                kResultOk
            }
            None => kInvalidArgument,
        }
    }

    unsafe fn normalizedParamToPlain(&self, id: u32, normalized: f64) -> f64 {
        model::to_plain(id, normalized)
    }

    unsafe fn plainParamToNormalized(&self, id: u32, plain: f64) -> f64 {
        model::to_normalized(id, plain)
    }

    unsafe fn getParamNormalized(&self, id: u32) -> f64 {
        self.values.get(id)
    }

    /// A latency change restarts the component; a program change reloads every value.
    unsafe fn setParamNormalized(&self, id: u32, value: f64) -> tresult {
        let latency = self.values.plain(LATENCY);
        if !self.values.set(id, value) {
            return kInvalidArgument;
        }
        if id == LATENCY && self.values.plain(LATENCY) != latency {
            self.restart(RestartFlags_::kLatencyChanged);
        }
        if id == PROGRAM {
            self.restart(RestartFlags_::kParamValuesChanged);
        }
        kResultOk
    }

    unsafe fn setComponentHandler(&self, handler: *mut IComponentHandler) -> tresult {
        *self.handler.lock().unwrap() = ComRef::from_raw(handler).map(|h| h.to_com_ptr());
        kResultOk
    }

    unsafe fn createView(&self, _name: *const c_char) -> *mut IPlugView {
        std::ptr::null_mut()
    }
}

impl IUnitInfoTrait for GainController {
    unsafe fn getUnitCount(&self) -> int32 {
        UNITS.len() as int32
    }

    unsafe fn getUnitInfo(&self, index: int32, info: *mut UnitInfo) -> tresult {
        let Some(&(id, parent, name, list)) = UNITS.get(index as usize) else { return kInvalidArgument };
        let info = &mut *info;
        info.id = id;
        info.parentUnitId = parent;
        copy_wstring(name, &mut info.name);
        info.programListId = list;
        kResultOk
    }

    unsafe fn getProgramListCount(&self) -> int32 {
        1
    }

    unsafe fn getProgramListInfo(&self, index: int32, info: *mut ProgramListInfo) -> tresult {
        if index != 0 {
            return kInvalidArgument;
        }
        let info = &mut *info;
        info.id = PROGRAM_LIST;
        copy_wstring("Factory", &mut info.name);
        info.programCount = PROGRAMS.len() as int32;
        kResultOk
    }

    unsafe fn getProgramName(&self, list: ProgramListID, index: int32, name: *mut String128) -> tresult {
        match PROGRAMS.get(index as usize) {
            Some((program, _, _)) if list == PROGRAM_LIST => {
                copy_wstring(program, &mut *name);
                kResultOk
            }
            _ => kInvalidArgument,
        }
    }

    unsafe fn getProgramInfo(&self, _list: ProgramListID, _index: int32, _attribute: vst3::Steinberg::Vst::CString, _value: *mut String128) -> tresult {
        kNotImplemented
    }

    unsafe fn hasProgramPitchNames(&self, _list: ProgramListID, _index: int32) -> tresult {
        kResultFalse
    }

    unsafe fn getProgramPitchName(&self, _list: ProgramListID, _index: int32, _pitch: int16, _name: *mut String128) -> tresult {
        kNotImplemented
    }

    unsafe fn getSelectedUnit(&self) -> UnitID {
        model::ROOT_UNIT
    }

    unsafe fn selectUnit(&self, _unit: UnitID) -> tresult {
        kResultOk
    }

    unsafe fn getUnitByBus(&self, _type: MediaType, _dir: BusDirection, _bus: int32, _channel: int32, _unit: *mut UnitID) -> tresult {
        kResultFalse
    }

    unsafe fn setUnitProgramData(&self, _list: int32, _index: int32, _data: *mut IBStream) -> tresult {
        kNotImplemented
    }
}

impl IConnectionPointTrait for GainController {
    unsafe fn connect(&self, other: *mut IConnectionPoint) -> tresult {
        *self.peer.lock().unwrap() = ComRef::from_raw(other).map(|p| p.to_com_ptr());
        kResultOk
    }

    unsafe fn disconnect(&self, _other: *mut IConnectionPoint) -> tresult {
        *self.peer.lock().unwrap() = None;
        kResultOk
    }

    /// The processor's latency message.
    unsafe fn notify(&self, message: *mut IMessage) -> tresult {
        let Some(message) = ComRef::from_raw(message) else { return kInvalidArgument };
        let id = message.getMessageID();
        if id.is_null() || CStr::from_ptr(id) != Self::LATENCY_MESSAGE {
            return kResultFalse;
        }
        let Some(attributes) = ComRef::from_raw(message.getAttributes()) else { return kResultFalse };
        let mut samples = 0;
        if attributes.getInt(c"samples".as_ptr(), &mut samples) != kResultOk {
            return kResultFalse;
        }
        self.processor_latency.store(samples, Ordering::Relaxed);
        kResultOk
    }
}
