//! A CLAP plugin's audio ports, and how a slot's channels go in and out of its main ones: mono
//! feeds both sides of a stereo input and a stereo output is averaged for a mono slot; slots wider
//! than stereo get left and right copied to the extra channels. Other ports get silence, and
//! what they put out is dropped.

use clack_extensions::audio_ports::{AudioPortFlags, AudioPortInfoBuffer, PluginAudioPorts};
use clack_host::prelude::PluginMainThreadHandle;

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Ports {
    /// Channels of each input port.
    pub inputs: Vec<usize>,
    pub outputs: Vec<usize>,
    /// The main ports (flagged main, else the first).
    pub main_in: Option<usize>,
    pub main_out: Option<usize>,
}

impl Ports {
    pub fn read(ext: Option<PluginAudioPorts>, plugin: &PluginMainThreadHandle) -> Ports {
        let Some(ext) = ext else { return Ports::default() };
        let side = |is_input: bool| {
            let mut buffer = AudioPortInfoBuffer::new();
            let ports: Vec<(usize, bool)> = (0..ext.count(plugin, is_input))
                .map(|index| match ext.get(plugin, index, is_input, &mut buffer) {
                    Some(info) => (info.channel_count as usize, info.flags.contains(AudioPortFlags::IS_MAIN)),
                    None => (0, false),
                })
                .collect();
            let main = ports.iter().position(|&(_, main)| main).or(if ports.is_empty() { None } else { Some(0) });
            (ports.into_iter().map(|(channels, _)| channels).collect::<Vec<_>>(), main)
        };
        let (inputs, main_in) = side(true);
        let (outputs, main_out) = side(false);
        Ports { inputs, outputs, main_in, main_out }
    }

    fn main_width(ports: &[usize], main: Option<usize>) -> usize {
        main.map_or(0, |i| ports[i])
    }

    /// "stereo in, stereo out", with how the slot's `channels` are fitted to it.
    pub fn describe(&self, channels: usize) -> String {
        let width = |n: usize| match n {
            0 => "no audio".to_string(),
            1 => "mono".to_string(),
            2 => "stereo".to_string(),
            n => format!("{n} channels"),
        };
        let (ins, outs) = (Self::main_width(&self.inputs, self.main_in), Self::main_width(&self.outputs, self.main_out));
        let mut text = format!("{} in, {} out", width(ins), width(outs));
        if channels == 1 && ins >= 2 {
            text += "; the mono input feeds left and right";
        }
        if channels == 1 && outs >= 2 {
            text += "; left and right averaged to mono";
        }
        if channels >= 2 && ins == 1 {
            text += "; left and right averaged into it";
        }
        if channels >= 2 && outs == 1 {
            text += "; copied to every channel";
        } else if channels > 2 && outs >= 2 {
            text += &format!("; left and right copied to all {channels} channels");
        }
        text
    }
}

/// Writes `frames` of the slot's input into the plugin's main input channels.
pub fn feed(slot: &[&[f32]], plugin: &mut [Vec<f32>], frames: usize) {
    match (slot.len(), plugin.len()) {
        (_, 0) => {}
        (0, _) => plugin.iter_mut().for_each(|c| c[..frames].fill(0.0)),
        (_, 1) if slot.len() >= 2 => {
            for (out, (l, r)) in plugin[0][..frames].iter_mut().zip(slot[0].iter().zip(slot[1])) {
                *out = 0.5 * (l + r);
            }
        }
        (n, _) => {
            for (index, channel) in plugin.iter_mut().enumerate() {
                match slot.get(if n == 1 { 0 } else { index }) {
                    Some(input) if index < 2 => channel[..frames].copy_from_slice(&input[..frames]),
                    _ => channel[..frames].fill(0.0),
                }
            }
        }
    }
}

/// Writes `frames` of the plugin's main output into the slot's channels.
pub fn collect(plugin: &[Vec<f32>], slot: &mut [&mut [f32]], frames: usize) {
    match (plugin.len(), slot.len()) {
        (_, 0) => {}
        (0, _) => slot.iter_mut().for_each(|c| c[..frames].fill(0.0)),
        (n, 1) if n >= 2 => {
            for (out, (l, r)) in slot[0][..frames].iter_mut().zip(plugin[0].iter().zip(&plugin[1])) {
                *out = 0.5 * (l + r);
            }
        }
        (n, _) => {
            for (index, channel) in slot.iter_mut().enumerate() {
                let source = if n == 1 { 0 } else { index % 2 };
                channel[..frames].copy_from_slice(&plugin[source][..frames]);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mono_feeds_both_sides_and_stereo_is_averaged_for_mono() {
        let mut plugin = vec![vec![9.0; 4]; 2];
        feed(&[&[1.0, 2.0, 3.0, 4.0]], &mut plugin, 4);
        assert_eq!(plugin, vec![vec![1.0, 2.0, 3.0, 4.0]; 2]);
        let mut out = [0.0; 4];
        collect(&[vec![1.0; 4], vec![3.0; 4]], &mut [&mut out], 4);
        assert_eq!(out, [2.0; 4]);
    }

    #[test]
    fn wide_slots_get_left_and_right_copies() {
        let (mut a, mut b, mut c, mut d) = ([0.0; 2], [0.0; 2], [0.0; 2], [0.0; 2]);
        collect(&[vec![1.0; 2], vec![2.0; 2]], &mut [&mut a, &mut b, &mut c, &mut d], 2);
        assert_eq!([a, b, c, d], [[1.0; 2], [2.0; 2], [1.0; 2], [2.0; 2]]);
        let mut mono = vec![vec![0.0; 2]];
        feed(&[&[1.0, 1.0], &[3.0, 3.0], &[7.0, 7.0]], &mut mono, 2);
        assert_eq!(mono[0], [2.0, 2.0]);
    }

    #[test]
    fn the_layout_says_how_the_slot_fits() {
        let ports = Ports { inputs: vec![2, 2], outputs: vec![2], main_in: Some(0), main_out: Some(0) };
        assert_eq!(ports.describe(2), "stereo in, stereo out");
        assert_eq!(ports.describe(1), "stereo in, stereo out; the mono input feeds left and right; left and right averaged to mono");
    }
}
