//! Church Hub Test Gain (VST3): the VST3 twin of the CLAP test plugin, for the plugin host's tests.
//! Adapted from the vst3 crate's examples/gain.rs (MIT/Apache-2.0, Micah Johnston).
//!
//! A processor (component) and a controller as separate classes, connected through
//! IConnectionPoint. Parameters: Gain (dB), Mode (Clean, Warm, Hot), Latency (samples: reported,
//! and applied as a delay; a change restarts the component), Crash (1: the next block aborts the
//! process), and Program (Default, Quiet, Loud: a program list through IUnitInfo). No editor.

#![allow(non_snake_case)]

mod controller;
mod model;
mod processor;

use controller::GainController;
use processor::GainProcessor;
use std::ffi::{c_char, c_void};
use vst3::Steinberg::Vst::*;
use vst3::Steinberg::*;
use vst3::{Class, ComRef, ComWrapper};

const NAME: &str = "Church Hub Test Gain (VST3)";
const VENDOR: &str = "Church Hub";
const VERSION: &str = "1.0.0";

fn copy_cstring(src: &str, dst: &mut [c_char]) {
    let bytes = src.as_bytes();
    let len = bytes.len().min(dst.len().saturating_sub(1));
    for (dst, src) in dst.iter_mut().zip(&bytes[..len]) {
        *dst = *src as c_char;
    }
    if let Some(end) = dst.get_mut(len) {
        *end = 0;
    }
}

fn copy_wstring(src: &str, dst: &mut [TChar]) {
    let mut len = 0;
    let room = dst.len().saturating_sub(1);
    for (dst, src) in dst.iter_mut().take(room).zip(src.encode_utf16()) {
        *dst = src as TChar;
        len += 1;
    }
    if let Some(end) = dst.get_mut(len) {
        *end = 0;
    }
}

/// A NUL-terminated UTF-16 string.
#[allow(clippy::unnecessary_cast)] // TChar is u16 here, i16 on some systems
unsafe fn read_wstring(string: *const TChar) -> String {
    let mut len = 0;
    while *string.add(len) != 0 {
        len += 1;
    }
    String::from_utf16_lossy(std::slice::from_raw_parts(string as *const u16, len))
}

unsafe fn write_stream(stream: *mut IBStream, data: &[u8]) -> tresult {
    let Some(stream) = ComRef::from_raw(stream) else { return kInvalidArgument };
    let mut written = 0;
    let result = stream.write(data.as_ptr() as *mut c_void, data.len() as int32, &mut written);
    if result == kResultOk && written as usize == data.len() {
        kResultOk
    } else {
        kResultFalse
    }
}

/// Up to `len` bytes from `stream`.
unsafe fn read_stream(stream: *mut IBStream, len: usize) -> Option<Vec<u8>> {
    let stream = ComRef::from_raw(stream)?;
    let mut data = vec![0u8; len];
    let mut read = 0;
    if stream.read(data.as_mut_ptr() as *mut c_void, len as int32, &mut read) != kResultOk {
        return None;
    }
    data.truncate(read.max(0) as usize);
    Some(data)
}

struct Factory;

impl Class for Factory {
    type Interfaces = (IPluginFactory2,);
}

impl Factory {
    fn classes() -> [(TUID, &'static str); 2] {
        [(GainProcessor::CID, "Audio Module Class"), (GainController::CID, "Component Controller Class")]
    }
}

impl IPluginFactoryTrait for Factory {
    unsafe fn getFactoryInfo(&self, info: *mut PFactoryInfo) -> tresult {
        let info = &mut *info;
        copy_cstring(VENDOR, &mut info.vendor);
        copy_cstring("https://github.com/radio-crestin/church-hub", &mut info.url);
        copy_cstring("", &mut info.email);
        info.flags = PFactoryInfo_::FactoryFlags_::kUnicode as int32;
        kResultOk
    }

    unsafe fn countClasses(&self) -> i32 {
        Self::classes().len() as i32
    }

    unsafe fn getClassInfo(&self, index: i32, info: *mut PClassInfo) -> tresult {
        let Some((cid, category)) = Self::classes().get(index as usize).copied() else { return kInvalidArgument };
        let info = &mut *info;
        info.cid = cid;
        info.cardinality = PClassInfo_::ClassCardinality_::kManyInstances as int32;
        copy_cstring(category, &mut info.category);
        copy_cstring(NAME, &mut info.name);
        kResultOk
    }

    unsafe fn createInstance(&self, cid: FIDString, iid: FIDString, obj: *mut *mut c_void) -> tresult {
        let instance = match *(cid as *const TUID) {
            GainProcessor::CID => ComWrapper::new(GainProcessor::new()).to_com_ptr::<FUnknown>(),
            GainController::CID => ComWrapper::new(GainController::new()).to_com_ptr::<FUnknown>(),
            _ => None,
        };
        match instance {
            Some(instance) => {
                let ptr = instance.as_ptr();
                ((*(*ptr).vtbl).queryInterface)(ptr, iid as *mut TUID, obj)
            }
            None => kInvalidArgument,
        }
    }
}

impl IPluginFactory2Trait for Factory {
    unsafe fn getClassInfo2(&self, index: i32, info: *mut PClassInfo2) -> tresult {
        let Some((cid, category)) = Self::classes().get(index as usize).copied() else { return kInvalidArgument };
        let info = &mut *info;
        info.cid = cid;
        info.cardinality = PClassInfo_::ClassCardinality_::kManyInstances as int32;
        copy_cstring(category, &mut info.category);
        copy_cstring(NAME, &mut info.name);
        info.classFlags = 0;
        copy_cstring("Fx|Tools", &mut info.subCategories);
        copy_cstring(VENDOR, &mut info.vendor);
        copy_cstring(VERSION, &mut info.version);
        copy_cstring("VST 3.7", &mut info.sdkVersion);
        kResultOk
    }
}

#[cfg(target_os = "windows")]
#[no_mangle]
extern "system" fn InitDll() -> bool {
    true
}

#[cfg(target_os = "windows")]
#[no_mangle]
extern "system" fn ExitDll() -> bool {
    true
}

#[cfg(target_os = "macos")]
#[no_mangle]
extern "system" fn BundleEntry(_bundle_ref: *mut c_void) -> bool {
    true
}

#[cfg(target_os = "macos")]
#[no_mangle]
extern "system" fn BundleExit() -> bool {
    true
}

#[cfg(target_os = "linux")]
#[no_mangle]
extern "system" fn ModuleEntry(_library_handle: *mut c_void) -> bool {
    true
}

#[cfg(target_os = "linux")]
#[no_mangle]
extern "system" fn ModuleExit() -> bool {
    true
}

#[no_mangle]
extern "system" fn GetPluginFactory() -> *mut IPluginFactory {
    ComWrapper::new(Factory).to_com_ptr::<IPluginFactory>().unwrap().into_raw()
}
