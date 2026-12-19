//! The host's side of the VST3 COM interfaces a plugin calls: the host application (and the
//! messages it creates), the component handler (edits from the plugin's window, restart
//! requests), memory streams for state, the parameter changes and event list handed to `process`,
//! and the frame around the editor (on Linux also the run loop, `super::runloop`).

use crate::backend::{Notice, ParamChange};
use std::cell::{Cell, RefCell, UnsafeCell};
use std::collections::HashMap;
use std::ffi::{c_char, c_void, CStr, CString};
use std::sync::{Arc, Mutex};
use vst3::Steinberg::Vst::*;
use vst3::Steinberg::*;
use vst3::{Class, ComPtr, ComWrapper, Interface};

pub fn wide_to_string(text: &[TChar]) -> String {
    let end = text.iter().position(|&c| c == 0).unwrap_or(text.len());
    String::from_utf16_lossy(&text[..end])
}

pub fn copy_wide(text: &str, out: &mut [TChar]) {
    let mut n = 0;
    for (unit, slot) in text.encode_utf16().zip(out.iter_mut()) {
        *slot = unit;
        n += 1;
    }
    if let Some(end) = out.get_mut(n.min(out.len().saturating_sub(1))) {
        *end = 0;
    }
}

pub fn c_to_string(text: &[c_char]) -> String {
    let bytes: Vec<u8> = text.iter().take_while(|&&c| c != 0).map(|&c| c as u8).collect();
    String::from_utf8_lossy(&bytes).into_owned()
}

fn same_iid(tuid: *const TUID, iid: &[u8; 16]) -> bool {
    !tuid.is_null() && unsafe { (*tuid).iter().zip(iid).all(|(&a, &b)| a as u8 == b) }
}

/// Queries `object` for `iid` into `out`, as `createInstance` answers.
unsafe fn query<T: Class>(object: ComWrapper<T>, iid: *const TUID, out: *mut *mut c_void) -> tresult {
    let Some(unknown) = object.to_com_ptr::<FUnknown>() else { return kNoInterface };
    let raw = unknown.as_ptr();
    ((*(*raw).vtbl).queryInterface)(raw, iid as *const TUID, out)
}

// ---------- host application ----------

pub struct HostApplication;

#[cfg(not(target_os = "linux"))]
impl Class for HostApplication {
    type Interfaces = (IHostApplication,);
}

/// On Linux the host context is also the run loop (`super::runloop`).
#[cfg(target_os = "linux")]
impl Class for HostApplication {
    type Interfaces = (IHostApplication, Linux::IRunLoop);
}

#[cfg(target_os = "linux")]
super::runloop::impl_run_loop!(HostApplication);

impl IHostApplicationTrait for HostApplication {
    unsafe fn getName(&self, name: *mut String128) -> tresult {
        copy_wide("Church Hub", &mut *name);
        kResultOk
    }

    unsafe fn createInstance(&self, cid: *mut TUID, iid: *mut TUID, obj: *mut *mut c_void) -> tresult {
        if same_iid(cid, &IMessage::IID) {
            query(ComWrapper::new(HostMessage::new()), iid, obj)
        } else if same_iid(cid, &IAttributeList::IID) {
            query(ComWrapper::new(AttributeList::default()), iid, obj)
        } else {
            *obj = std::ptr::null_mut();
            kNoInterface
        }
    }
}

// ---------- messages between a plugin's component and controller ----------

pub struct HostMessage {
    id: Mutex<Option<CString>>,
    attributes: ComPtr<IAttributeList>,
}

impl HostMessage {
    fn new() -> Self {
        let attributes = ComWrapper::new(AttributeList::default()).to_com_ptr::<IAttributeList>().expect("IAttributeList");
        Self { id: Mutex::new(None), attributes }
    }
}

impl Class for HostMessage {
    type Interfaces = (IMessage,);
}

impl IMessageTrait for HostMessage {
    unsafe fn getMessageID(&self) -> FIDString {
        self.id.lock().unwrap_or_else(|p| p.into_inner()).as_ref().map_or(std::ptr::null(), |id| id.as_ptr())
    }

    unsafe fn setMessageID(&self, id: FIDString) {
        let id = (!id.is_null()).then(|| CStr::from_ptr(id).to_owned());
        *self.id.lock().unwrap_or_else(|p| p.into_inner()) = id;
    }

    unsafe fn getAttributes(&self) -> *mut IAttributeList {
        self.attributes.as_ptr()
    }
}

enum Attribute {
    Int(i64),
    Float(f64),
    Text(Vec<TChar>),
    Binary(Vec<u8>),
}

#[derive(Default)]
pub struct AttributeList {
    values: Mutex<HashMap<String, Attribute>>,
}

impl Class for AttributeList {
    type Interfaces = (IAttributeList,);
}

impl AttributeList {
    fn key(id: IAttributeList_::AttrID) -> Option<String> {
        (!id.is_null()).then(|| unsafe { CStr::from_ptr(id) }.to_string_lossy().into_owned())
    }

    fn set(&self, id: IAttributeList_::AttrID, value: Attribute) -> tresult {
        let Some(key) = Self::key(id) else { return kInvalidArgument };
        self.values.lock().unwrap_or_else(|p| p.into_inner()).insert(key, value);
        kResultOk
    }

    fn get<T>(&self, id: IAttributeList_::AttrID, read: impl FnOnce(&Attribute) -> Option<T>) -> Option<T> {
        let key = Self::key(id)?;
        self.values.lock().unwrap_or_else(|p| p.into_inner()).get(&key).and_then(read)
    }
}

impl IAttributeListTrait for AttributeList {
    unsafe fn setInt(&self, id: IAttributeList_::AttrID, value: int64) -> tresult {
        self.set(id, Attribute::Int(value))
    }

    unsafe fn getInt(&self, id: IAttributeList_::AttrID, value: *mut int64) -> tresult {
        match self.get(id, |a| if let Attribute::Int(v) = a { Some(*v) } else { None }) {
            Some(v) => {
                *value = v;
                kResultOk
            }
            None => kResultFalse,
        }
    }

    unsafe fn setFloat(&self, id: IAttributeList_::AttrID, value: f64) -> tresult {
        self.set(id, Attribute::Float(value))
    }

    unsafe fn getFloat(&self, id: IAttributeList_::AttrID, value: *mut f64) -> tresult {
        match self.get(id, |a| if let Attribute::Float(v) = a { Some(*v) } else { None }) {
            Some(v) => {
                *value = v;
                kResultOk
            }
            None => kResultFalse,
        }
    }

    unsafe fn setString(&self, id: IAttributeList_::AttrID, string: *const TChar) -> tresult {
        if string.is_null() {
            return kInvalidArgument;
        }
        let mut text = Vec::new();
        let mut p = string;
        while *p != 0 {
            text.push(*p);
            p = p.add(1);
        }
        text.push(0);
        self.set(id, Attribute::Text(text))
    }

    unsafe fn getString(&self, id: IAttributeList_::AttrID, string: *mut TChar, size_in_bytes: uint32) -> tresult {
        let room = size_in_bytes as usize / std::mem::size_of::<TChar>();
        let copied = self.get(id, |a| {
            if let Attribute::Text(text) = a {
                let n = text.len().min(room);
                std::ptr::copy_nonoverlapping(text.as_ptr(), string, n);
                if n > 0 {
                    *string.add(n - 1) = 0;
                }
                Some(())
            } else {
                None
            }
        });
        if copied.is_some() {
            kResultOk
        } else {
            kResultFalse
        }
    }

    unsafe fn setBinary(&self, id: IAttributeList_::AttrID, data: *const c_void, size_in_bytes: uint32) -> tresult {
        let bytes = if data.is_null() { Vec::new() } else { std::slice::from_raw_parts(data as *const u8, size_in_bytes as usize).to_vec() };
        self.set(id, Attribute::Binary(bytes))
    }

    unsafe fn getBinary(&self, id: IAttributeList_::AttrID, data: *mut *const c_void, size_in_bytes: *mut uint32) -> tresult {
        // The pointer stays valid while the list lives and the value isn't replaced.
        match self.get(id, |a| if let Attribute::Binary(b) = a { Some((b.as_ptr(), b.len())) } else { None }) {
            Some((ptr, len)) => {
                *data = ptr as *const c_void;
                *size_in_bytes = len as uint32;
                kResultOk
            }
            None => kResultFalse,
        }
    }
}

// ---------- component handler ----------

/// What the plugin's side tells the host, shared by the handler, the frame and the backend.
pub struct Feedback {
    pub notices: Mutex<Vec<Notice>>,
    /// Edits from the plugin's window, on their way to its audio processor (normalized values).
    pub to_audio: Mutex<rtrb::Producer<ParamChange>>,
}

impl Feedback {
    pub fn notice(&self, notice: Notice) {
        let mut notices = self.notices.lock().unwrap_or_else(|p| p.into_inner());
        if !notices.contains(&notice) {
            notices.push(notice);
        }
    }

    pub fn send_to_audio(&self, change: ParamChange) -> bool {
        self.to_audio.lock().unwrap_or_else(|p| p.into_inner()).push(change).is_ok()
    }
}

pub struct ComponentHandler {
    pub feedback: Arc<Feedback>,
}

impl Class for ComponentHandler {
    type Interfaces = (IComponentHandler, IComponentHandler2);
}

impl IComponentHandlerTrait for ComponentHandler {
    unsafe fn beginEdit(&self, _id: ParamID) -> tresult {
        kResultOk
    }

    unsafe fn performEdit(&self, id: ParamID, value: ParamValue) -> tresult {
        self.feedback.send_to_audio(ParamChange { id, value });
        self.feedback.notice(Notice::ParamChanged { id });
        kResultOk
    }

    unsafe fn endEdit(&self, _id: ParamID) -> tresult {
        kResultOk
    }

    unsafe fn restartComponent(&self, flags: int32) -> tresult {
        use RestartFlags_::*;
        let flags = flags as u32;
        if flags & kReloadComponent as u32 != 0 {
            self.feedback.notice(Notice::RestartRequested);
        }
        if flags & kLatencyChanged as u32 != 0 {
            self.feedback.notice(Notice::LatencyChanged);
        }
        if flags & (kParamValuesChanged | kParamTitlesChanged) as u32 != 0 {
            self.feedback.notice(Notice::ParamsChanged);
        }
        kResultOk
    }
}

impl IComponentHandler2Trait for ComponentHandler {
    unsafe fn setDirty(&self, state: TBool) -> tresult {
        if state != 0 {
            self.feedback.notice(Notice::Dirty);
        }
        kResultOk
    }

    unsafe fn requestOpenEditor(&self, _name: FIDString) -> tresult {
        kNotImplemented
    }

    unsafe fn startGroupEdit(&self) -> tresult {
        kResultOk
    }

    unsafe fn finishGroupEdit(&self) -> tresult {
        kResultOk
    }
}

// ---------- the frame around the editor ----------

pub struct PlugFrame {
    pub feedback: Arc<Feedback>,
}

#[cfg(not(target_os = "linux"))]
impl Class for PlugFrame {
    type Interfaces = (IPlugFrame,);
}

/// On Linux the frame is also the run loop the editor draws from (`super::runloop`).
#[cfg(target_os = "linux")]
impl Class for PlugFrame {
    type Interfaces = (IPlugFrame, Linux::IRunLoop);
}

#[cfg(target_os = "linux")]
super::runloop::impl_run_loop!(PlugFrame);

impl IPlugFrameTrait for PlugFrame {
    unsafe fn resizeView(&self, view: *mut IPlugView, new_size: *mut ViewRect) -> tresult {
        if view.is_null() || new_size.is_null() {
            return kInvalidArgument;
        }
        let rect = *new_size;
        let (width, height) = ((rect.right - rect.left).max(1) as u32, (rect.bottom - rect.top).max(1) as u32);
        self.feedback.notice(Notice::ResizeEditor { width, height });
        ((*(*view).vtbl).onSize)(view, new_size);
        kResultOk
    }
}

// ---------- memory streams ----------

#[derive(Default)]
pub struct MemoryStream {
    data: RefCell<Vec<u8>>,
    position: Cell<usize>,
}

impl MemoryStream {
    pub fn with(bytes: &[u8]) -> ComWrapper<Self> {
        ComWrapper::new(Self { data: RefCell::new(bytes.to_vec()), position: Cell::new(0) })
    }

    pub fn empty() -> ComWrapper<Self> {
        ComWrapper::new(Self::default())
    }

    pub fn bytes(&self) -> Vec<u8> {
        self.data.borrow().clone()
    }
}

impl Class for MemoryStream {
    type Interfaces = (IBStream,);
}

impl IBStreamTrait for MemoryStream {
    unsafe fn read(&self, buffer: *mut c_void, bytes: int32, read: *mut int32) -> tresult {
        let data = self.data.borrow();
        let start = self.position.get().min(data.len());
        let n = (bytes.max(0) as usize).min(data.len() - start);
        if n > 0 {
            std::ptr::copy_nonoverlapping(data.as_ptr().add(start), buffer as *mut u8, n);
        }
        self.position.set(start + n);
        if !read.is_null() {
            *read = n as int32;
        }
        kResultOk
    }

    unsafe fn write(&self, buffer: *mut c_void, bytes: int32, written: *mut int32) -> tresult {
        let n = bytes.max(0) as usize;
        let mut data = self.data.borrow_mut();
        let start = self.position.get();
        if data.len() < start + n {
            data.resize(start + n, 0);
        }
        if n > 0 {
            std::ptr::copy_nonoverlapping(buffer as *const u8, data.as_mut_ptr().add(start), n);
        }
        self.position.set(start + n);
        if !written.is_null() {
            *written = n as int32;
        }
        kResultOk
    }

    // The seek modes are i32 on Windows, u32 elsewhere.
    #[allow(clippy::unnecessary_cast)]
    unsafe fn seek(&self, pos: int64, mode: int32, result: *mut int64) -> tresult {
        use IBStream_::IStreamSeekMode_::*;
        let len = self.data.borrow().len() as i64;
        let base = match mode as u32 {
            m if m == kIBSeekSet as u32 => 0,
            m if m == kIBSeekCur as u32 => self.position.get() as i64,
            m if m == kIBSeekEnd as u32 => len,
            _ => return kInvalidArgument,
        };
        let target = (base + pos).max(0);
        self.position.set(target as usize);
        if !result.is_null() {
            *result = target;
        }
        kResultOk
    }

    unsafe fn tell(&self, pos: *mut int64) -> tresult {
        if !pos.is_null() {
            *pos = self.position.get() as int64;
        }
        kResultOk
    }
}

// ---------- parameter changes for `process` ----------

const QUEUE_POINTS: usize = 64;
pub const MAX_QUEUES: usize = 256;

/// One parameter's points in a block. Preallocated: adding never allocates.
pub struct ParamQueue {
    id: Cell<ParamID>,
    points: UnsafeCell<Vec<(int32, ParamValue)>>,
}

impl Class for ParamQueue {
    type Interfaces = (IParamValueQueue,);
}

impl ParamQueue {
    fn new() -> Self {
        Self { id: Cell::new(0), points: UnsafeCell::new(Vec::with_capacity(QUEUE_POINTS)) }
    }

    #[allow(clippy::mut_from_ref)]
    fn points(&self) -> &mut Vec<(int32, ParamValue)> {
        // Only the audio thread touches a queue, one call at a time.
        unsafe { &mut *self.points.get() }
    }

    /// The last value in the block.
    pub fn last(&self) -> Option<(ParamID, ParamValue)> {
        self.points().last().map(|&(_, v)| (self.id.get(), v))
    }
}

impl IParamValueQueueTrait for ParamQueue {
    unsafe fn getParameterId(&self) -> ParamID {
        self.id.get()
    }

    unsafe fn getPointCount(&self) -> int32 {
        self.points().len() as int32
    }

    unsafe fn getPoint(&self, index: int32, offset: *mut int32, value: *mut ParamValue) -> tresult {
        match self.points().get(index.max(0) as usize) {
            Some(&(o, v)) => {
                *offset = o;
                *value = v;
                kResultOk
            }
            None => kResultFalse,
        }
    }

    unsafe fn addPoint(&self, offset: int32, value: ParamValue, index: *mut int32) -> tresult {
        let points = self.points();
        if points.len() == points.capacity() {
            points.pop();
        }
        points.push((offset, value));
        if !index.is_null() {
            *index = points.len() as int32 - 1;
        }
        kResultOk
    }
}

/// The parameter changes for one block, in or out. Preallocated for `MAX_QUEUES` parameters.
pub struct ParamChanges {
    queues: Vec<ComWrapper<ParamQueue>>,
    pointers: Vec<*mut IParamValueQueue>,
    used: Cell<usize>,
}

impl Class for ParamChanges {
    type Interfaces = (IParameterChanges,);
}

impl ParamChanges {
    pub fn new() -> ComWrapper<Self> {
        let queues: Vec<ComWrapper<ParamQueue>> = (0..MAX_QUEUES).map(|_| ComWrapper::new(ParamQueue::new())).collect();
        let pointers = queues.iter().map(|q| q.as_com_ref::<IParamValueQueue>().expect("IParamValueQueue").as_ptr()).collect();
        ComWrapper::new(Self { queues, pointers, used: Cell::new(0) })
    }

    pub fn clear(&self) {
        for queue in &self.queues[..self.used.get()] {
            queue.points().clear();
        }
        self.used.set(0);
    }

    fn queue_for(&self, id: ParamID) -> Option<usize> {
        let used = self.used.get();
        if let Some(i) = self.queues[..used].iter().position(|q| q.id.get() == id) {
            return Some(i);
        }
        if used == self.queues.len() {
            return None;
        }
        self.queues[used].id.set(id);
        self.queues[used].points().clear();
        self.used.set(used + 1);
        Some(used)
    }

    /// Adds a point at the block's start (a change from the host).
    pub fn add(&self, id: ParamID, value: ParamValue) {
        if let Some(i) = self.queue_for(id) {
            unsafe { self.queues[i].addPoint(0, value, std::ptr::null_mut()) };
        }
    }

    /// Each parameter's last value in the block (changes the plugin made).
    pub fn each_last(&self, mut f: impl FnMut(ParamID, ParamValue)) {
        for queue in &self.queues[..self.used.get()] {
            if let Some((id, value)) = queue.last() {
                f(id, value);
            }
        }
    }
}

impl IParameterChangesTrait for ParamChanges {
    unsafe fn getParameterCount(&self) -> int32 {
        self.used.get() as int32
    }

    unsafe fn getParameterData(&self, index: int32) -> *mut IParamValueQueue {
        if (0..self.used.get() as i32).contains(&index) {
            self.pointers[index as usize]
        } else {
            std::ptr::null_mut()
        }
    }

    unsafe fn addParameterData(&self, id: *const ParamID, index: *mut int32) -> *mut IParamValueQueue {
        if id.is_null() {
            return std::ptr::null_mut();
        }
        match self.queue_for(*id) {
            Some(i) => {
                if !index.is_null() {
                    *index = i as int32;
                }
                self.pointers[i]
            }
            None => std::ptr::null_mut(),
        }
    }
}

/// No notes: the slots run effects.
pub struct EventList;

impl Class for EventList {
    type Interfaces = (IEventList,);
}

impl IEventListTrait for EventList {
    unsafe fn getEventCount(&self) -> int32 {
        0
    }

    unsafe fn getEvent(&self, _index: int32, _event: *mut Event) -> tresult {
        kResultFalse
    }

    unsafe fn addEvent(&self, _event: *mut Event) -> tresult {
        kResultOk
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_memory_stream_reads_back_what_was_written() {
        let stream = MemoryStream::empty();
        let ptr = stream.to_com_ptr::<IBStream>().unwrap();
        let mut written = 0;
        let mut bytes = *b"hello";
        unsafe {
            ptr.write(bytes.as_mut_ptr() as *mut c_void, 5, &mut written);
            ptr.seek(1, IBStream_::IStreamSeekMode_::kIBSeekSet as int32, std::ptr::null_mut());
            let mut out = [0u8; 8];
            let mut read = 0;
            ptr.read(out.as_mut_ptr() as *mut c_void, 8, &mut read);
            assert_eq!((written, read, &out[..4]), (5, 4, &b"ello"[..]));
        }
        assert_eq!(stream.bytes(), b"hello");
    }

    #[test]
    fn parameter_changes_keep_one_queue_per_parameter() {
        let changes = ParamChanges::new();
        changes.add(7, 0.25);
        changes.add(9, 0.5);
        changes.add(7, 0.75);
        let mut seen = Vec::new();
        changes.each_last(|id, v| seen.push((id, v)));
        assert_eq!(seen, vec![(7, 0.75), (9, 0.5)]);
        changes.clear();
        assert_eq!(unsafe { changes.getParameterCount() }, 0);
    }

    #[test]
    fn messages_carry_attributes() {
        let host = ComWrapper::new(HostApplication);
        let app = host.to_com_ptr::<IHostApplication>().unwrap();
        let mut obj = std::ptr::null_mut();
        let mut cid: TUID = [0; 16];
        let mut iid: TUID = [0; 16];
        for (i, b) in IMessage::IID.iter().enumerate() {
            cid[i] = *b as i8;
            iid[i] = *b as i8;
        }
        unsafe {
            assert_eq!(app.createInstance(&mut cid, &mut iid, &mut obj), kResultOk);
            let message = ComPtr::<IMessage>::from_raw(obj as *mut IMessage).unwrap();
            message.setMessageID(c"hello".as_ptr());
            assert_eq!(CStr::from_ptr(message.getMessageID()).to_str().unwrap(), "hello");
            let attributes = message.getAttributes();
            let list = vst3::ComRef::from_raw(attributes).unwrap();
            list.setInt(c"n".as_ptr(), 42);
            let mut n = 0;
            assert_eq!(list.getInt(c"n".as_ptr(), &mut n), kResultOk);
            assert_eq!(n, 42);
        }
    }
}
