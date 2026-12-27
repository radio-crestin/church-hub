//! The audio interfaces: every host's devices, read in full once and kept until a refresh (WASAPI takes a quarter
//! second per input to say its formats), and the silent `null` device last.
//!
//! Hosts: CoreAudio on macOS; WASAPI on Windows, plus ASIO with the `asio` feature (listed first: a mixer's ASIO
//! driver carries every USB channel on one clock, where its WASAPI endpoints may carry only 8); ALSA on Linux, which
//! PipeWire and PulseAudio serve through their ALSA plug-ins.

use crate::null::{NULL_CHANNELS, NULL_DEVICE_ID, NULL_SAMPLE_RATE};
use crate::practice::PRACTICE_DEVICE_ID;
use cpal::traits::{DeviceTrait, HostTrait};
use serde::Serialize;
use std::collections::BTreeMap;
use std::sync::{Mutex, MutexGuard};

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    /// Stable id to save and open by: `<host>:<device>` (cpal's DeviceId), or `null`.
    pub id: String,
    pub name: String,
    /// The host API it comes through: "CoreAudio", "WASAPI", "ASIO", "ALSA", "Null".
    pub host: String,
    pub inputs: u16,
    pub outputs: u16,
    /// Standard rates it takes (both ways, when it has both).
    pub sample_rates: Vec<u32>,
    /// The rate it runs at now: a stream follows it unless asked for another.
    pub default_sample_rate: Option<u32>,
    pub buffer_sizes: Option<BufferRange>,
    /// Looks like a Behringer/Midas mixer's USB interface.
    pub mixer: bool,
    pub default_input: bool,
    pub default_output: bool,
    /// What the user should know about it, as keys the app translates: `wasapi-8-channels` (a mixer's WASAPI
    /// endpoint carries USB 1-8 only, and this build has no ASIO).
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
pub struct BufferRange {
    pub min: u32,
    pub max: u32,
}

/// Words that name a mixer's USB interface, once a lone "X" is joined to the word after it ("X-AIR" → XAIR).
const MIXER_WORDS: [&str; 14] = [
    "XR18", "XR16", "XR12", "X18", "X16", "X12", "X32", "M32", "DN32", "DL32", "WING", "XAIR",
    "XUSB", "XLIVE",
];

const STANDARD_RATES: [u32; 6] = [44_100, 48_000, 88_200, 96_000, 176_400, 192_000];

/// Mixer USB interfaces as their drivers name them: macOS "X18/XR18", "X-USB"; Windows "IN 1-8 (BEHRINGER X-AIR)",
/// "X-AIR ASIO Driver"; the M32's DN32-USB, DL32, X-LIVE, Wing. Whole words, so "Swing" is not a Wing.
pub fn looks_like_mixer(name: &str) -> bool {
    let words: Vec<String> = name
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_ascii_uppercase)
        .collect();
    let mut i = 0;
    while i < words.len() {
        let word = match words.get(i + 1) {
            Some(next) if words[i] == "X" && ["AIR", "USB", "LIVE"].contains(&next.as_str()) => {
                i += 1;
                format!("X{next}")
            }
            _ => words[i].clone(),
        };
        if MIXER_WORDS.contains(&word.as_str()) {
            return true;
        }
        i += 1;
    }
    false
}

/// The ASIO SDK holds one driver per process, and cpal loads a driver for anything it asks one (listing devices,
/// reading a device's formats, opening it): one at a time, every one of those under this lock.
static ASIO_DRIVERS: Mutex<()> = Mutex::new(());

pub(crate) fn asio_lock(host: cpal::HostId) -> Option<MutexGuard<'static, ()>> {
    (host.name() == "ASIO").then(|| ASIO_DRIVERS.lock().unwrap_or_else(|p| p.into_inner()))
}

/// The hosts this build has, ASIO first.
fn hosts() -> Vec<cpal::HostId> {
    let mut ids = cpal::available_hosts();
    ids.sort_by_key(|id| id.name() != "ASIO");
    ids
}

fn asio_built() -> bool {
    cpal::available_hosts().iter().any(|h| h.name() == "ASIO")
}

/// The last listing, kept until a refresh.
static LISTED: Mutex<Option<Vec<DeviceInfo>>> = Mutex::new(None);

/// The name of every device ever listed, by its id: one that was unplugged is known by it in another socket.
static NAMES: Mutex<BTreeMap<String, String>> = Mutex::new(BTreeMap::new());

/// Every device, the null one last. `refresh` reads the hosts again (after a device was plugged in).
pub fn list_devices(refresh: bool) -> Vec<DeviceInfo> {
    let mut listed = LISTED.lock().unwrap_or_else(|p| p.into_inner());
    if refresh || listed.is_none() {
        let mut devices: Vec<DeviceInfo> = hosts().into_iter().flat_map(host_devices).collect();
        devices.extend(made_up());
        let mut names = NAMES.lock().unwrap_or_else(|p| p.into_inner());
        names.extend(devices.iter().map(|d| (d.id.clone(), d.name.clone())));
        *listed = Some(devices);
    }
    listed.clone().unwrap_or_default()
}

/// The devices that are no hardware, the null one last.
fn made_up() -> Vec<DeviceInfo> {
    let mut devices = crate::test_cards::listed();
    devices.push(null_device());
    devices
}

/// The name of a device as last listed, unplugged since or not. Never asks the drivers, which can take seconds or not
/// answer at all.
pub fn listed_name(id: &str) -> Option<String> {
    let names = NAMES.lock().unwrap_or_else(|p| p.into_inner());
    names.get(id).cloned()
}

/// One device from the listing, by id (else by name: some systems change ids across replugs). For one that is no
/// hardware the drivers aren't asked; the practice card is in no listing.
pub fn find_device_info(id: &str) -> Option<DeviceInfo> {
    if id == NULL_DEVICE_ID || id == PRACTICE_DEVICE_ID || crate::test_cards::find(id).is_some() {
        return made_up().into_iter().find(|d| d.id == id);
    }
    let devices = list_devices(false);
    devices
        .iter()
        .find(|d| d.id == id)
        .or_else(|| devices.iter().find(|d| d.name == id))
        .cloned()
}

pub(crate) fn null_device() -> DeviceInfo {
    DeviceInfo {
        id: NULL_DEVICE_ID.into(),
        name: "No audio device".into(),
        host: "Null".into(),
        inputs: NULL_CHANNELS,
        outputs: NULL_CHANNELS,
        sample_rates: STANDARD_RATES.to_vec(),
        default_sample_rate: Some(NULL_SAMPLE_RATE),
        buffer_sizes: Some(BufferRange { min: 16, max: 1024 }),
        mixer: false,
        default_input: false,
        default_output: false,
        notes: Vec::new(),
    }
}

/// A host's devices, described; none when the host can't start.
fn host_devices(host_id: cpal::HostId) -> Vec<DeviceInfo> {
    let _asio = asio_lock(host_id);
    let Ok(host) = cpal::host_from_id(host_id) else {
        return Vec::new();
    };
    let id_of = |d: Option<cpal::Device>| d.and_then(|d| d.id().ok()).map(|i| i.to_string());
    let default_input = id_of(host.default_input_device());
    let default_output = id_of(host.default_output_device());
    let Ok(devices) = host.devices() else {
        return Vec::new();
    };
    devices
        .filter_map(|device| describe(host_id.name(), &device))
        .map(|mut info| {
            info.default_input = default_input.as_deref() == Some(info.id.as_str());
            info.default_output = default_output.as_deref() == Some(info.id.as_str());
            info
        })
        .collect()
}

fn describe(host: &str, device: &cpal::Device) -> Option<DeviceInfo> {
    let id = device.id().ok()?.to_string();
    let name = device
        .description()
        .ok()
        .map(|d| d.name().to_string())
        .unwrap_or_else(|| id.clone());
    let inputs: Vec<_> = device
        .supported_input_configs()
        .map(|c| c.collect())
        .unwrap_or_default();
    let outputs: Vec<_> = device
        .supported_output_configs()
        .map(|c| c.collect())
        .unwrap_or_default();
    let max_channels = |configs: &[cpal::SupportedStreamConfigRange]| {
        configs.iter().map(|c| c.channels()).max().unwrap_or(0)
    };
    let takes = |configs: &[cpal::SupportedStreamConfigRange], rate: u32| {
        configs.is_empty() || configs.iter().any(|c| c.contains_rate(rate))
    };
    let sample_rates = STANDARD_RATES
        .into_iter()
        .filter(|&rate| takes(&inputs, rate) && takes(&outputs, rate))
        .collect();
    let buffer_sizes = outputs
        .iter()
        .chain(&inputs)
        .find_map(|c| match c.buffer_size() {
            cpal::SupportedBufferSize::Range { min, max } => Some(BufferRange {
                min: *min,
                max: *max,
            }),
            cpal::SupportedBufferSize::Unknown => None,
        });
    let default_sample_rate = device
        .default_output_config()
        .or_else(|_| device.default_input_config())
        .ok()
        .map(|c| c.sample_rate());
    // A device whose formats can't be read (busy, its sound server not running for this user) can't be opened
    // either; ALSA's own `null` PCM is what the null device already is.
    if (inputs.is_empty() && outputs.is_empty()) || (host == "ALSA" && id.ends_with(":null")) {
        return None;
    }
    let mixer = looks_like_mixer(&name);
    let mut notes = Vec::new();
    if mixer && host == "WASAPI" && !asio_built() {
        notes.push("wasapi-8-channels".to_string());
    }
    Some(DeviceInfo {
        id,
        name,
        host: host.into(),
        inputs: max_channels(&inputs),
        outputs: max_channels(&outputs),
        sample_rates,
        default_sample_rate,
        buffer_sizes,
        mixer,
        default_input: false,
        default_output: false,
        notes,
    })
}

/// Whether opening `id` loads an ASIO driver, of which a process runs one at a time.
pub fn is_asio(id: &str) -> bool {
    id.parse::<cpal::DeviceId>()
        .is_ok_and(|id| id.host().name() == "ASIO")
}

/// Opens a cpal device by its saved id, in the host the id names, else by name in every host: ASIO only for an ASIO
/// id or a bare name, as looking there loads each driver in turn, and a card that is gone is looked for every few
/// seconds.
pub(crate) fn find_cpal_device(id: &str) -> Option<(cpal::HostId, cpal::Device)> {
    let device_id = id.parse::<cpal::DeviceId>().ok();
    if let Some(device_id) = &device_id {
        let host_id = device_id.host();
        let _asio = asio_lock(host_id);
        if let Some(device) = cpal::host_from_id(host_id)
            .ok()
            .and_then(|h| h.device_by_id(device_id))
        {
            return Some((host_id, device));
        }
    }
    let name = listed_name(id).unwrap_or_else(|| id.to_string());
    let skip_asio = device_id.is_some_and(|id| id.host().name() != "ASIO");
    let hosts = hosts()
        .into_iter()
        .filter(|host| !(skip_asio && host.name() == "ASIO"));
    hosts.into_iter().find_map(|host_id| {
        let _asio = asio_lock(host_id);
        let host = cpal::host_from_id(host_id).ok()?;
        let mut devices = host.devices().ok()?;
        devices
            .find(|d| {
                d.description()
                    .ok()
                    .map(|n| n.name().to_string())
                    .as_deref()
                    == Some(name.as_str())
            })
            .map(|d| (host_id, d))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn recognises_mixer_usb_interfaces() {
        for name in [
            "IN 1-8 (BEHRINGER X-AIR)",
            "X-AIR ASIO Driver",
            "X AIR",
            "XAIR",
            "X18/XR18",
            "XR18",
            "XR16",
            "XR12",
            "X-USB",
            "IN 1-32 (BEHRINGER X-USB)",
            "X-USB ASIO Driver",
            "X32 Rack",
            "M32 DN32-USB",
            "DL32",
            "X-LIVE",
            "WING",
        ] {
            assert!(looks_like_mixer(name), "{name}");
        }
        for name in [
            "MacBook Pro Microphone",
            "BlackHole 2ch",
            "Scarlett 2i2 USB",
            "Speakers (Waves SoundGrid)",
            "Digital Audio Interface (2- Cam Link 4K)",
            "Swing Audio",
            "Maxim X180",
            "XUSBHub",
        ] {
            assert!(!looks_like_mixer(name), "{name}");
        }
    }

    #[test]
    fn the_null_device_is_always_listed_last() {
        let devices = list_devices(false);
        assert_eq!(devices.last().map(|d| d.id.as_str()), Some("null"));
        assert_eq!(
            find_device_info("null").map(|d| d.inputs),
            Some(NULL_CHANNELS)
        );
    }
}
