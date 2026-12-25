//! Windows' own volume, changed for real and put back: run by hand on a
//! Windows computer with a sound output (a virtual one will do):
//! `cargo test -p system-volume --test windows_volume -- --ignored --nocapture`
//! It plays no sound: all it opens is the output's volume.
#![cfg(windows)]

mod support;

use std::sync::Arc;

use support::{follow_each_other, with_the_volume_put_back, Sound, Speaker, CHECK_LIMIT};
use system_volume::open_windows_output;
use windows::core::{Result as Windows, HSTRING};
use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{
    eConsole, eRender, IMMDevice, IMMDeviceEnumerator, MMDeviceEnumerator,
};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED, STGM_READ,
};

/// The output that was the default one when the check began, by its id: only
/// that one is changed, whatever becomes the default meanwhile.
struct WindowsSpeaker {
    id: HSTRING,
    name: String,
}

fn devices() -> Windows<IMMDeviceEnumerator> {
    // SAFETY: COM is started on this thread first, and stays up until the
    // program, which only runs this check, ends.
    unsafe {
        CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
    }
}

impl WindowsSpeaker {
    fn default_one() -> Windows<Self> {
        // SAFETY: plain calls on live interfaces; GetId's string is copied,
        // then freed as its docs ask.
        unsafe {
            let device: IMMDevice = devices()?.GetDefaultAudioEndpoint(eRender, eConsole)?;
            let id = device.GetId()?;
            let copied = id.to_hstring();
            CoTaskMemFree(Some(id.as_ptr().cast()));
            let name = device
                .OpenPropertyStore(STGM_READ)?
                .GetValue(&PKEY_Device_FriendlyName)?;
            Ok(Self {
                id: copied,
                name: name.to_string(),
            })
        }
    }

    fn volume(&self) -> Windows<IAudioEndpointVolume> {
        // SAFETY: plain calls on live interfaces, on the thread that asked.
        unsafe { devices()?.GetDevice(&self.id)?.Activate(CLSCTX_ALL, None) }
    }
}

fn said<T>(result: Windows<T>) -> Result<T, String> {
    result.map_err(|e| e.to_string())
}

// SAFETY, for its calls: plain ones on a live interface, no event context given.
impl Speaker for WindowsSpeaker {
    fn id(&self) -> String {
        self.id.to_string()
    }

    fn name(&self) -> String {
        self.name.clone()
    }

    fn sound(&self) -> Result<Sound, String> {
        said(self.volume().and_then(|it| unsafe {
            Ok(Sound {
                volume: it.GetMasterVolumeLevelScalar()?,
                muted: it.GetMute()?.as_bool(),
            })
        }))
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        said(
            self.volume()
                .and_then(|it| unsafe { it.SetMasterVolumeLevelScalar(volume, std::ptr::null()) }),
        )
    }

    fn mute(&self) -> Result<(), String> {
        said(
            self.volume()
                .and_then(|it| unsafe { it.SetMute(true, std::ptr::null()) }),
        )
    }
}

#[test]
#[ignore = "changes the computer's volume"]
fn church_hub_and_windows_follow_each_other() {
    with_the_volume_put_back(
        || Ok(Arc::new(said(WindowsSpeaker::default_one())?)),
        CHECK_LIMIT,
        |guard| follow_each_other(guard, Box::new(open_windows_output)),
    )
    .unwrap();
}
