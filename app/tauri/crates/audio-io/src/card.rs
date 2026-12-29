//! A sound card as cpal opens it. One device does both ways on most hosts; Linux's sound server (PulseAudio, or
//! PipeWire in its place) splits a card into a source and a sink, joined here again, so that a mixer's inputs and
//! outputs still run as one stream.

use cpal::traits::{DeviceTrait, HostTrait};
use cpal::{SampleFormat, SupportedBufferSize, SupportedStreamConfigRange};

const SOUND_SERVER: &str = "PulseAudio";

/// The smallest period asked of the sound server, 5 ms at 48 kHz: it mixes every program's sound, and crackles
/// under less.
const SERVER_MIN_FRAMES: u32 = 256;

#[derive(Clone)]
pub(crate) struct Card {
    pub host: cpal::HostId,
    /// The device it records from, and the one it plays to: the same one, but on the sound server.
    pub input: Option<cpal::Device>,
    pub output: Option<cpal::Device>,
}

impl Card {
    fn both_ways(host: cpal::HostId, device: cpal::Device) -> Self {
        Self {
            host,
            input: Some(device.clone()),
            output: Some(device),
        }
    }

    /// The device the card is saved and named by.
    fn main(&self) -> Option<&cpal::Device> {
        self.output.as_ref().or(self.input.as_ref())
    }

    pub fn id(&self) -> Option<String> {
        self.main().and_then(id_of)
    }

    pub fn name(&self) -> Option<String> {
        let description = self.main()?.description().ok()?;
        Some(description.name().to_string())
    }

    pub fn records_by(&self, id: Option<&str>) -> bool {
        id.is_some() && self.input.as_ref().and_then(id_of).as_deref() == id
    }

    pub fn plays_by(&self, id: Option<&str>) -> bool {
        id.is_some() && self.output.as_ref().and_then(id_of).as_deref() == id
    }

    /// The rate it runs at now, or why its driver won't say.
    pub fn rate(&self) -> Result<u32, String> {
        let playing = self.output.as_ref().map(|d| d.default_output_config());
        let config = match (playing, &self.input) {
            (Some(Ok(config)), _) => Ok(config),
            (_, Some(device)) => device.default_input_config(),
            (Some(refused), None) => refused,
            (None, None) => return Err("The card has no device".into()),
        };
        config.map(|c| c.sample_rate()).map_err(|e| e.to_string())
    }

    pub fn input_configs(&self) -> Vec<SupportedStreamConfigRange> {
        let Some(device) = &self.input else {
            return Vec::new();
        };
        if self.is_served() {
            return served_config(device.default_input_config());
        }
        device
            .supported_input_configs()
            .map(Iterator::collect)
            .unwrap_or_default()
    }

    pub fn output_configs(&self) -> Vec<SupportedStreamConfigRange> {
        let Some(device) = &self.output else {
            return Vec::new();
        };
        if self.is_served() {
            return served_config(device.default_output_config());
        }
        device
            .supported_output_configs()
            .map(Iterator::collect)
            .unwrap_or_default()
    }

    /// The source it records from on Linux's sound server, by the server's name for it; none on another host.
    #[cfg(target_os = "linux")]
    pub fn served_source(&self) -> Option<String> {
        let id = self
            .input
            .as_ref()
            .filter(|_| self.is_served())?
            .id()
            .ok()?;
        Some(id.id().to_string())
    }

    fn is_served(&self) -> bool {
        self.host.name() == SOUND_SERVER
    }
}

pub(crate) fn id_of(device: &cpal::Device) -> Option<String> {
    device.id().ok().map(|id| id.to_string())
}

/// The sound server takes any rate, format and number of channels for any card and converts them: what it says of
/// the card itself is its own channels.
fn served_config(
    own: Result<cpal::SupportedStreamConfig, cpal::Error>,
) -> Vec<SupportedStreamConfigRange> {
    let Ok(own) = own else { return Vec::new() };
    let buffer_size = match *own.buffer_size() {
        SupportedBufferSize::Range { max, .. } => SupportedBufferSize::Range {
            min: SERVER_MIN_FRAMES.min(max),
            max,
        },
        SupportedBufferSize::Unknown => SupportedBufferSize::Unknown,
    };
    vec![SupportedStreamConfigRange::new(
        own.channels(),
        8_000,
        192_000,
        buffer_size,
        SampleFormat::F32,
    )]
}

/// The hosts this build has, ASIO first. On Linux the sound server's cards, which every program shares; ALSA's
/// own, which one program holds at a time, only where no server runs.
pub(crate) fn hosts() -> Vec<cpal::HostId> {
    let mut ids = cpal::available_hosts();
    let served = ids
        .iter()
        .any(|id| id.name() == SOUND_SERVER && cpal::host_from_id(*id).is_ok());
    let left_out = if served { "ALSA" } else { SOUND_SERVER };
    ids.retain(|id| id.name() != left_out);
    ids.sort_by_key(|id| id.name() != "ASIO");
    ids
}

/// A host's cards.
pub(crate) fn cards(host_id: cpal::HostId, host: &cpal::Host) -> Vec<Card> {
    let Ok(devices) = host.devices() else {
        return Vec::new();
    };
    match host_id.name() {
        SOUND_SERVER => served_cards(host_id, devices.collect()),
        "ALSA" => devices
            .filter(|device| device.id().is_ok_and(|id| is_alsa_card(id.id())))
            .map(|device| Card::both_ways(host_id, device))
            .collect(),
        _ => devices
            .map(|device| Card::both_ways(host_id, device))
            .collect(),
    }
}

/// The card a saved id names, listed or not.
pub(crate) fn card_by_id(host: &cpal::Host, id: &cpal::DeviceId) -> Option<Card> {
    if id.host().name() == SOUND_SERVER {
        let id = id.to_string();
        return cards(host.id(), host)
            .into_iter()
            .find(|card| card.records_by(Some(&id)) || card.plays_by(Some(&id)));
    }
    let device = host.device_by_id(id)?;
    Some(Card::both_ways(id.host(), device))
}

/// ALSA lists a card a dozen times over, by number, by speaker layout and by converter. One entry each is enough:
/// the one that converts to what it is asked for, and the system's own choice.
fn is_alsa_card(id: &str) -> bool {
    let numbered = |card: &str| {
        card.split(',')
            .next()
            .is_some_and(|c| c.parse::<u32>().is_ok())
    };
    id == "default"
        || id
            .strip_prefix("plughw:CARD=")
            .is_some_and(|card| !numbered(card))
}

fn served_cards(host: cpal::HostId, devices: Vec<cpal::Device>) -> Vec<Card> {
    let name = |device: &cpal::Device| {
        device
            .id()
            .map(|id| id.id().to_string())
            .unwrap_or_default()
    };
    let (sources, sinks): (Vec<_>, Vec<_>) = devices
        .into_iter()
        .partition(|device| device.default_input_config().is_ok());
    let source_names: Vec<String> = sources.iter().map(name).collect();
    let sink_names: Vec<String> = sinks.iter().map(name).collect();
    joined(&source_names, &sink_names)
        .into_iter()
        .map(|(source, sink)| Card {
            host,
            input: source.map(|i| sources[i].clone()),
            output: sink.map(|i| sinks[i].clone()),
        })
        .collect()
}

/// Which source and sink make one card, by their names: `alsa_input.<card>.<profile>` and
/// `alsa_output.<card>.<profile>`, where the card has one of each. The others stay on their own. What a sink plays
/// is a source too (`<sink>.monitor`): not a card, so left out.
fn joined(sources: &[String], sinks: &[String]) -> Vec<(Option<usize>, Option<usize>)> {
    fn cards_of<'a>(names: &'a [String], prefix: &str) -> Vec<Option<&'a str>> {
        let card = |name: &'a String| {
            let (card, _profile) = name.strip_prefix(prefix)?.rsplit_once('.')?;
            Some(card)
        };
        names.iter().map(card).collect()
    }
    fn only(cards: &[Option<&str>], card: &str) -> Option<usize> {
        let mut found = (0..cards.len()).filter(|i| cards[*i] == Some(card));
        found.next().filter(|_| found.next().is_none())
    }
    let source_cards = cards_of(sources, "alsa_input.");
    let sink_cards = cards_of(sinks, "alsa_output.");
    let source_of = |sink: usize| {
        let card = sink_cards[sink]?;
        only(&sink_cards, card)?;
        only(&source_cards, card)
    };
    let mut cards: Vec<_> = (0..sinks.len())
        .map(|sink| (source_of(sink), Some(sink)))
        .collect();
    for (source, name) in sources.iter().enumerate() {
        let taken = cards.iter().any(|(own, _)| *own == Some(source));
        if !taken && !name.ends_with(".monitor") {
            cards.push((Some(source), None));
        }
    }
    cards
}

#[cfg(test)]
mod tests {
    use super::*;

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn a_mixer_the_sound_server_splits_is_one_card_again() {
        let sources = names(&[
            "alsa_output.usb-BEHRINGER_X18_XR18-00.multichannel-output.monitor",
            "alsa_input.usb-BEHRINGER_X18_XR18-00.multichannel-input",
            "alsa_input.usb-Cam_Link_4K-02.analog-stereo",
        ]);
        let sinks = names(&["alsa_output.usb-BEHRINGER_X18_XR18-00.multichannel-output"]);
        assert_eq!(
            joined(&sources, &sinks),
            [(Some(1), Some(0)), (Some(2), None)]
        );
    }

    #[test]
    fn a_card_with_several_outputs_keeps_them_apart() {
        let sources = names(&["alsa_input.pci-0000_00_1f.3.analog-stereo"]);
        let sinks = names(&[
            "alsa_output.pci-0000_00_1f.3.analog-stereo",
            "alsa_output.pci-0000_00_1f.3.hdmi-stereo",
            "bluez_output.AC_12_2F_00_00_00.1",
        ]);
        assert_eq!(
            joined(&sources, &sinks),
            [
                (None, Some(0)),
                (None, Some(1)),
                (None, Some(2)),
                (Some(0), None)
            ]
        );
    }

    #[test]
    fn alsa_lists_each_card_once() {
        for id in ["default", "plughw:CARD=X18XR18,DEV=0"] {
            assert!(is_alsa_card(id), "{id}");
        }
        for id in [
            "null",
            "hw:CARD=X18XR18,DEV=0",
            "plughw:CARD=1,DEV=0",
            "sysdefault:CARD=X18XR18",
            "surround51:CARD=X18XR18,DEV=0",
        ] {
            assert!(!is_alsa_card(id), "{id}");
        }
    }
}
