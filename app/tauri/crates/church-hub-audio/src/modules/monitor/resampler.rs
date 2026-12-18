//! A card's rate to Opus's 48 kHz, on the monitor's worker thread: the monitor joins the card at whatever rate it
//! runs (a recording's 44.1 or 96 kHz), never forcing it to 48. Cubic (Catmull-Rom) interpolation, a few
//! multiplies a sample: enough for a headphone monitor, cheap beside a running recording.

pub struct Resampler {
    channels: usize,
    /// Input frames per output frame.
    step: f64,
    /// Where the next output frame falls, in frames of `pending`.
    position: f64,
    /// Interleaved input not yet used up; it starts with one silent frame, the first point's left neighbour.
    pending: Vec<f32>,
}

impl Resampler {
    pub fn new(channels: usize, from: u32, to: u32) -> Self {
        Self {
            channels,
            step: from as f64 / to as f64,
            position: 1.0,
            pending: vec![0.0; channels],
        }
    }

    /// Takes interleaved frames at the card's rate and appends them at the output rate to `out`.
    pub fn push(&mut self, input: &[f32], out: &mut Vec<f32>) {
        let c = self.channels;
        self.pending.extend_from_slice(input);
        let frames = self.pending.len() / c;
        // Each output frame needs the frames around it: one before, two after.
        while self.position + 2.0 < frames as f64 {
            let i = self.position as usize;
            let t = (self.position - i as f64) as f32;
            for ch in 0..c {
                let at = |f: usize| self.pending[f * c + ch];
                out.push(catmull_rom(at(i - 1), at(i), at(i + 1), at(i + 2), t));
            }
            self.position += self.step;
        }
        let keep_from = (self.position as usize).saturating_sub(1).min(frames);
        self.pending.drain(..keep_from * c);
        self.position -= keep_from as f64;
    }
}

fn catmull_rom(p0: f32, p1: f32, p2: f32, p3: f32, t: f32) -> f32 {
    let a = -0.5 * p0 + 1.5 * p1 - 1.5 * p2 + 0.5 * p3;
    let b = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3;
    let c = -0.5 * p0 + 0.5 * p2;
    ((a * t + b) * t + c) * t + p1
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tone(rate: u32, hz: f32, frames: usize) -> Vec<f32> {
        (0..frames)
            .flat_map(|i| {
                let s = (i as f32 / rate as f32 * hz * std::f32::consts::TAU).sin() * 0.5;
                [s, -s]
            })
            .collect()
    }

    #[test]
    fn a_second_at_44_1_or_96_khz_becomes_a_second_at_48() {
        for from in [44_100, 88_200, 96_000] {
            let mut r = Resampler::new(2, from, 48_000);
            let input = tone(from, 1000.0, from as usize);
            let mut out = Vec::new();
            // In uneven blocks, as the ring hands them out.
            for block in input.chunks(2 * 441) {
                r.push(block, &mut out);
            }
            let frames = out.len() / 2;
            assert!((47_990..=48_000).contains(&frames), "{from}: {frames}");
        }
    }

    #[test]
    fn a_tone_keeps_its_pitch_and_level() {
        let mut r = Resampler::new(2, 44_100, 48_000);
        let mut out = Vec::new();
        r.push(&tone(44_100, 1000.0, 44_100), &mut out);
        let left: Vec<f32> = out.chunks(2).map(|f| f[0]).collect();
        let expected = tone(48_000, 1000.0, left.len());
        // Away from the first frames, within a hundredth of full scale of the tone at 48 kHz itself.
        let worst = left
            .iter()
            .zip(expected.chunks(2).map(|f| f[0]))
            .skip(10)
            .map(|(a, b)| (a - b).abs())
            .fold(0.0, f32::max);
        assert!(worst < 0.01, "off by {worst}");
        assert!(
            out.chunks(2).all(|f| (f[0] + f[1]).abs() < 1e-6),
            "channels stay apart"
        );
    }
}
