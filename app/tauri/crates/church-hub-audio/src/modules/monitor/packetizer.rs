//! A stream's frames, in blocks of any size, cut into whole Opus packets.

use super::encoder::{Encoder, FRAME, MAX_PACKET};

pub struct Packetizer {
    encoder: Encoder,
    channels: usize,
    pending: Vec<f32>,
    packet: Vec<u8>,
}

impl Packetizer {
    pub fn new(channels: usize, bitrate: i32) -> Result<Self, String> {
        Ok(Self {
            encoder: Encoder::new(channels, bitrate)?,
            channels,
            pending: Vec::with_capacity(FRAME * channels),
            packet: vec![0; MAX_PACKET],
        })
    }

    /// Takes interleaved frames and hands out each finished packet.
    pub fn push(&mut self, samples: &[f32], mut emit: impl FnMut(&[u8])) {
        let whole = FRAME * self.channels;
        let mut rest = samples;
        while !rest.is_empty() {
            let take = (whole - self.pending.len()).min(rest.len());
            self.pending.extend_from_slice(&rest[..take]);
            rest = &rest[take..];
            if self.pending.len() < whole {
                break;
            }
            match self.encoder.encode(&self.pending, &mut self.packet) {
                Ok(len) => emit(&self.packet[..len]),
                Err(e) => crate::log!(Error, "{e}"),
            }
            self.pending.clear();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_of_any_size_become_whole_packets() {
        let mut p = Packetizer::new(2, 128_000).unwrap();
        let mut sizes = Vec::new();
        // 64-frame blocks of a 1 kHz tone, 30 of them: 1920 frames, four 480-frame packets.
        for block in 0..30 {
            let samples: Vec<f32> = (0..64)
                .flat_map(|i| {
                    let t = (block * 64 + i) as f32 / 48_000.0;
                    let s = (t * 1000.0 * std::f32::consts::TAU).sin() * 0.5;
                    [s, s]
                })
                .collect();
            p.push(&samples, |packet| sizes.push(packet.len()));
        }
        assert_eq!(sizes.len(), 4);
        assert!(
            sizes.iter().all(|s| *s > 10 && *s < MAX_PACKET),
            "{sizes:?}"
        );
    }
}
