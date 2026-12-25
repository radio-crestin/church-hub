//! Windows' default output, whose volume is the one of the taskbar's slider.

use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
    COINIT_MULTITHREADED,
};

use crate::Output;

/// COM on this thread, for as long as it is held.
struct Com;

impl Com {
    fn start() -> Result<Self, String> {
        // SAFETY: undone by CoUninitialize on the same thread (Com is not Send).
        unsafe { CoInitializeEx(None, COINIT_MULTITHREADED) }
            .ok()
            .map_err(failed)?;
        Ok(Self)
    }
}

impl Drop for Com {
    fn drop(&mut self) {
        // SAFETY: pairs with the CoInitializeEx of `start`.
        unsafe { CoUninitialize() }
    }
}

struct WindowsOutput {
    // Fields drop in order: the interfaces before COM.
    volume: IAudioEndpointVolume,
    device: IMMDevice,
    _com: Com,
}

fn failed(error: windows::core::Error) -> String {
    format!("Windows' volume: {error}")
}

pub fn open() -> Result<Box<dyn Output>, String> {
    let com = Com::start()?;
    // SAFETY: COM is running on this thread, and the interfaces stay on it.
    let (device, volume) = unsafe {
        let devices: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).map_err(failed)?;
        let device = devices
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(failed)?;
        let volume = device
            .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
            .map_err(failed)?;
        (device, volume)
    };
    Ok(Box::new(WindowsOutput {
        volume,
        device,
        _com: com,
    }))
}

impl Output for WindowsOutput {
    fn id(&self) -> Result<String, String> {
        // SAFETY: GetId's string is copied, then freed as its docs ask.
        unsafe {
            let id = self.device.GetId().map_err(failed)?;
            let copied = id.to_string();
            CoTaskMemFree(Some(id.as_ptr().cast()));
            copied.map_err(|e| format!("Windows' output has no readable id: {e}"))
        }
    }

    fn volume(&self) -> Result<f32, String> {
        // SAFETY: a plain call on a live interface.
        unsafe { self.volume.GetMasterVolumeLevelScalar() }.map_err(failed)
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        // SAFETY: a plain call on a live interface; no event context is given.
        unsafe {
            self.volume
                .SetMasterVolumeLevelScalar(volume.clamp(0.0, 1.0), std::ptr::null())
        }
        .map_err(failed)
    }
}
