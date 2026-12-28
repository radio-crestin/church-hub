//! Loading a VST3 module (the bundle's binary) and reading its factory: macOS through CFBundle
//! (plugins expect `bundleEntry` with their bundle), Windows and Linux through the library file in
//! the bundle's `Contents/<arch>-<os>/` (or a single-file .vst3 on Windows).

use super::com::{c_to_string, wide_to_string, HostApplication};
use std::path::Path;
use vst3::Steinberg::*;
use vst3::{ComPtr, ComWrapper};

pub struct Module {
    factory: ComPtr<IPluginFactory>,
    // Plugins are never unloaded: the process ends with its plugin.
}

/// One class in the factory, as the host needs it.
#[derive(Debug, Clone)]
pub struct ClassInfo {
    pub cid: TUID,
    pub name: String,
    pub category: String,
    pub sub_categories: String,
    pub vendor: String,
    pub version: String,
}

type GetFactory = unsafe extern "system" fn() -> *mut IPluginFactory;

#[cfg(target_os = "macos")]
fn open(path: &Path) -> Result<GetFactory, String> {
    use std::ffi::{c_char, c_void, CString};
    type CFRef = *const c_void;
    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFURLCreateFromFileSystemRepresentation(allocator: CFRef, buffer: *const u8, length: isize, is_directory: u8) -> CFRef;
        fn CFBundleCreate(allocator: CFRef, url: CFRef) -> CFRef;
        fn CFBundleLoadExecutable(bundle: CFRef) -> u8;
        fn CFBundleGetFunctionPointerForName(bundle: CFRef, name: CFRef) -> *mut c_void;
        fn CFStringCreateWithCString(allocator: CFRef, text: *const c_char, encoding: u32) -> CFRef;
        fn CFRelease(object: CFRef);
    }
    const UTF8: u32 = 0x0800_0100;
    // Which file is the binary can be unclear: then macOS decides, below.
    if let Ok(binary) = crate::mac_bundle::binary(path) {
        crate::mac_cpu::check(&binary)?;
    }
    let bytes = path.as_os_str().as_encoded_bytes();
    unsafe {
        let url = CFURLCreateFromFileSystemRepresentation(std::ptr::null(), bytes.as_ptr(), bytes.len() as isize, 1);
        if url.is_null() {
            return Err("not a bundle path".into());
        }
        let bundle = CFBundleCreate(std::ptr::null(), url);
        CFRelease(url);
        if bundle.is_null() {
            return Err("not a bundle".into());
        }
        if CFBundleLoadExecutable(bundle) == 0 {
            return Err("its binary wouldn't load (damaged, or made for another system)".into());
        }
        let function = |name: &str| {
            let name = CString::new(name).expect("no nul");
            let string = CFStringCreateWithCString(std::ptr::null(), name.as_ptr(), UTF8);
            let pointer = CFBundleGetFunctionPointerForName(bundle, string);
            CFRelease(string);
            pointer
        };
        let entry = function("bundleEntry");
        if !entry.is_null() {
            let entry: unsafe extern "C" fn(CFRef) -> bool = std::mem::transmute(entry);
            if !entry(bundle) {
                return Err("its bundleEntry failed".into());
            }
        }
        let factory = function("GetPluginFactory");
        if factory.is_null() {
            return Err("it has no GetPluginFactory".into());
        }
        // The bundle stays loaded for good.
        Ok(std::mem::transmute::<*mut c_void, GetFactory>(factory))
    }
}

#[cfg(not(target_os = "macos"))]
fn open(path: &Path) -> Result<GetFactory, String> {
    let binary = binary_in(path)?;
    unsafe {
        let library = libloading::Library::new(&binary).map_err(|e| format!("its binary wouldn't load: {e}"))?;
        #[cfg(windows)]
        if let Ok(init) = library.get::<unsafe extern "system" fn() -> bool>(b"InitDll\0").map(|symbol| *symbol) {
            if !init() {
                return Err("its InitDll failed".into());
            }
        }
        #[cfg(not(windows))]
        if let Ok(entry) = library.get::<unsafe extern "system" fn(*mut std::ffi::c_void) -> bool>(b"ModuleEntry\0").map(|symbol| *symbol) {
            let raw = libloading::os::unix::Library::from(library);
            let handle = raw.into_raw();
            if !entry(handle) {
                return Err("its ModuleEntry failed".into());
            }
            let library = libloading::Library::from(libloading::os::unix::Library::from_raw(handle));
            let factory = *library.get::<GetFactory>(b"GetPluginFactory\0").map_err(|_| "it has no GetPluginFactory".to_string())?;
            std::mem::forget(library);
            return Ok(factory);
        }
        let factory = *library.get::<GetFactory>(b"GetPluginFactory\0").map_err(|_| "it has no GetPluginFactory".to_string())?;
        std::mem::forget(library);
        Ok(factory)
    }
}

/// The library inside a bundle for this system, or the path itself (a single-file plugin).
#[cfg(not(target_os = "macos"))]
fn binary_in(path: &Path) -> Result<std::path::PathBuf, String> {
    if path.is_file() {
        return Ok(path.to_owned());
    }
    let stem = path.file_stem().ok_or("no name")?.to_string_lossy().into_owned();
    let (dirs, extension): (&[&str], &str) = if cfg!(windows) {
        (if cfg!(target_arch = "aarch64") { &["arm64-win", "arm64ec-win", "arm64x-win"] } else { &["x86_64-win"] }, "vst3")
    } else {
        (if cfg!(target_arch = "aarch64") { &["aarch64-linux"] } else { &["x86_64-linux"] }, "so")
    };
    dirs.iter()
        .map(|dir| path.join("Contents").join(dir).join(format!("{stem}.{extension}")))
        .find(|p| p.is_file())
        .ok_or_else(|| "it has no binary for this system".to_string())
}

impl Module {
    pub fn load(path: &Path) -> Result<Self, String> {
        let get_factory = open(path)?;
        let factory = unsafe { ComPtr::from_raw(get_factory()) }.ok_or("its factory is missing")?;
        if let Some(factory3) = factory.cast::<IPluginFactory3>() {
            let host = ComWrapper::new(HostApplication);
            if let Some(context) = host.to_com_ptr::<FUnknown>() {
                unsafe { factory3.setHostContext(context.as_ptr()) };
            }
        }
        Ok(Self { factory })
    }

    pub fn factory(&self) -> &ComPtr<IPluginFactory> {
        &self.factory
    }

    pub fn vendor(&self) -> String {
        let mut info: PFactoryInfo = unsafe { std::mem::zeroed() };
        if unsafe { self.factory.getFactoryInfo(&mut info) } == kResultOk {
            c_to_string(&info.vendor)
        } else {
            String::new()
        }
    }

    pub fn classes(&self) -> Vec<ClassInfo> {
        let factory2 = self.factory.cast::<IPluginFactory2>();
        let factory3 = self.factory.cast::<IPluginFactory3>();
        let count = unsafe { self.factory.countClasses() };
        let mut classes = Vec::new();
        for index in 0..count {
            let mut info: PClassInfo = unsafe { std::mem::zeroed() };
            if unsafe { self.factory.getClassInfo(index, &mut info) } != kResultOk {
                continue;
            }
            let mut class = ClassInfo {
                cid: info.cid,
                name: c_to_string(&info.name),
                category: c_to_string(&info.category),
                sub_categories: String::new(),
                vendor: String::new(),
                version: String::new(),
            };
            if let Some(factory2) = &factory2 {
                let mut info2: PClassInfo2 = unsafe { std::mem::zeroed() };
                if unsafe { factory2.getClassInfo2(index, &mut info2) } == kResultOk {
                    class.sub_categories = c_to_string(&info2.subCategories);
                    class.vendor = c_to_string(&info2.vendor);
                    class.version = c_to_string(&info2.version);
                }
            }
            if let Some(factory3) = &factory3 {
                let mut info_w: PClassInfoW = unsafe { std::mem::zeroed() };
                if unsafe { factory3.getClassInfoUnicode(index, &mut info_w) } == kResultOk {
                    let name = wide_to_string(&info_w.name);
                    if !name.is_empty() {
                        class.name = name;
                    }
                }
            }
            classes.push(class);
        }
        classes
    }
}
