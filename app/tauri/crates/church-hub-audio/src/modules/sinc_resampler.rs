//! Stereo sound from one rate to another, which may move while it runs (the broadcast feed's `ClockLock`): a windowed
//! sinc, so what is heard stays as it was up to 20 kHz, or up to what the lower rate carries.

/// Input frames on each side of an output frame at equal rates.
const HALF: usize = 32;
/// Steps between two input frames the filter is tabled at; between them it is interpolated.
const PHASES: usize = 256;
const KAISER_BETA: f64 = 8.0;

pub struct SincResampler {
    /// Input frames per output frame at a stretch of 1.
    step: f64,
    half: usize,
    /// `PHASES + 1` rows of `2 * half` taps.
    table: Vec<f32>,
    /// Where the next output frame lies in `pending`, in input frames.
    position: f64,
    pending: Vec<f32>,
}

impl SincResampler {
    pub fn new(from: f64, to: f64) -> Self {
        let step = from / to;
        // Making the rate lower, the filter is as much longer and cuts as much lower.
        let half = (HALF as f64 * step.max(1.0)).ceil() as usize;
        Self {
            step,
            half,
            table: table(half, 0.96 / step.max(1.0)),
            position: half as f64,
            pending: vec![0.0; 2 * half],
        }
    }

    /// Takes stereo frames and appends them to `out`, `stretch` times as long.
    pub fn push(&mut self, input: &[f32], stretch: f64, out: &mut Vec<f32>) {
        self.pending.extend_from_slice(input);
        let frames = self.pending.len() / 2;
        let taps = 2 * self.half;
        while self.position as usize + self.half < frames {
            let whole = self.position as usize;
            let phase = (self.position - whole as f64) * PHASES as f64;
            let row = phase as usize;
            let part = (phase - row as f64) as f32;
            let near = &self.table[row * taps..(row + 1) * taps];
            let next = &self.table[(row + 1) * taps..(row + 2) * taps];
            let from = whole + 1 - self.half;
            let around = &self.pending[2 * from..2 * (from + taps)];
            let (mut left, mut right) = (0.0f32, 0.0f32);
            for ((frame, a), b) in around.as_chunks::<2>().0.iter().zip(near).zip(next) {
                let tap = a + (b - a) * part;
                left += frame[0] * tap;
                right += frame[1] * tap;
            }
            out.extend([left, right]);
            self.position += self.step / stretch;
        }
        let done = (self.position as usize + 1)
            .saturating_sub(self.half)
            .min(frames);
        self.pending.drain(..2 * done);
        self.position -= done as f64;
    }
}

/// The filter's taps at each phase, `cut` its edge as a part of the input's half rate; each row sums to 1.
fn table(half: usize, cut: f64) -> Vec<f32> {
    let taps = 2 * half;
    let mut table = Vec::with_capacity((PHASES + 1) * taps);
    for phase in 0..=PHASES {
        let part = phase as f64 / PHASES as f64;
        let row: Vec<f64> = (0..taps)
            .map(|tap| {
                let x = tap as f64 + 1.0 - half as f64 - part;
                sinc(x * cut) * kaiser(x / half as f64)
            })
            .collect();
        let sum: f64 = row.iter().sum();
        table.extend(row.iter().map(|tap| (tap / sum) as f32));
    }
    table
}

fn sinc(x: f64) -> f64 {
    let x = x * std::f64::consts::PI;
    if x.abs() < 1e-9 {
        1.0
    } else {
        x.sin() / x
    }
}

fn kaiser(x: f64) -> f64 {
    if x.abs() >= 1.0 {
        return 0.0;
    }
    bessel(KAISER_BETA * (1.0 - x * x).sqrt()) / bessel(KAISER_BETA)
}

/// The modified Bessel function I0, by its series.
fn bessel(x: f64) -> f64 {
    let (mut sum, mut term, mut k) = (1.0, 1.0, 1.0);
    while term > sum * 1e-12 {
        term *= (x / (2.0 * k)).powi(2);
        sum += term;
        k += 1.0;
    }
    sum
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A tone at `from` through the resampler, against the same tone at 48 kHz: the worst difference, in dB.
    fn worst_db(from: f64, hz: f64, stretch: f64) -> f64 {
        let mut resampler = SincResampler::new(from, 48_000.0);
        let input: Vec<f32> = (0..from as usize)
            .flat_map(|i| {
                let s = (i as f64 / from * hz * std::f64::consts::TAU).sin() as f32 * 0.5;
                [s, -s]
            })
            .collect();
        let mut out = Vec::new();
        for block in input.chunks(2 * 441) {
            resampler.push(block, stretch, &mut out);
        }
        let worst = out
            .chunks(2)
            .enumerate()
            .skip(200)
            .map(|(i, frame)| {
                let t = i as f64 / 48_000.0 / stretch;
                let ideal = (t * hz * std::f64::consts::TAU).sin() * 0.5;
                (f64::from(frame[0]) - ideal)
                    .abs()
                    .max((f64::from(frame[0] + frame[1])).abs())
            })
            .fold(0.0, f64::max);
        20.0 * (worst / 0.5).log10()
    }

    #[test]
    fn a_tone_is_itself_at_every_card_rate_and_stretch() {
        for (from, hz, stretch) in [
            (48_000.0, 1_000.0, 1.0),
            (48_000.0, 18_000.0, 1.000_03),
            (44_100.0, 15_000.0, 0.999_9),
            (96_000.0, 15_000.0, 1.0),
        ] {
            let db = worst_db(from, hz, stretch);
            assert!(db < -70.0, "{hz} Hz at {from}: {db} dB");
        }
    }

    #[test]
    fn what_the_lower_rate_cannot_carry_is_left_out() {
        let mut resampler = SincResampler::new(48_000.0, 16_000.0);
        let hiss: Vec<f32> = (0..48_000)
            .flat_map(|i| {
                [(f64::from(i) / 48_000.0 * 10_000.0 * std::f64::consts::TAU).sin() as f32; 2]
            })
            .collect();
        let mut out = Vec::new();
        resampler.push(&hiss, 1.0, &mut out);
        let loudest = out.iter().skip(400).fold(0.0f32, |a, s| a.max(s.abs()));
        assert!(loudest < 0.001, "10 kHz folded into {loudest}");
    }
}
