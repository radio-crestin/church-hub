//! Sound from one rate to another, at a rate that may move while it runs (a card's clock against another's): a
//! windowed sinc, so what is heard stays as it was up to 20 kHz.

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
    /// The next output frame's filter, and the pending frame it starts at (`load`).
    taps: Vec<f32>,
    from: usize,
    /// Where the next output frame lies in `pending`, in input frames.
    position: f64,
    /// The input still needed, a run of frames per channel; and how many frames before it are gone.
    pending: Vec<Vec<f32>>,
    gone: u64,
}

impl SincResampler {
    pub fn new(channels: usize, from: f64, to: f64) -> Self {
        let step = from / to;
        // Making the rate lower, the filter is as much longer and cuts as much lower.
        let half = (HALF as f64 * step.max(1.0)).ceil() as usize;
        Self {
            step,
            half,
            table: table(half, 0.96 / step.max(1.0)),
            taps: vec![0.0; 2 * half],
            from: 0,
            position: half as f64,
            pending: vec![vec![0.0; half]; channels],
            gone: 0,
        }
    }

    /// Takes interleaved frames and appends them to `out`, `stretch` times as long.
    pub fn push(&mut self, input: &[f32], stretch: f64, out: &mut Vec<f32>) {
        self.feed(input);
        while self.load() {
            out.extend((0..self.pending.len()).map(|c| self.sample(c)));
            self.advance(self.step / stretch);
        }
        self.trim();
    }

    /// Takes interleaved frames, to be read with `load`, `sample` and `advance`.
    pub fn feed(&mut self, input: &[f32]) {
        let channels = self.pending.len();
        for (c, pending) in self.pending.iter_mut().enumerate() {
            pending.extend(input.iter().skip(c).step_by(channels));
        }
    }

    /// Readies the next output frame; false while the input it needs isn't all there.
    pub fn load(&mut self) -> bool {
        if !self.reaches(self.at()) {
            return false;
        }
        let whole = self.position as usize;
        let phase = (self.position - whole as f64) * PHASES as f64;
        let row = phase as usize;
        let part = (phase - row as f64) as f32;
        let width = self.taps.len();
        let near = &self.table[row * width..(row + 1) * width];
        let next = &self.table[(row + 1) * width..(row + 2) * width];
        for ((tap, a), b) in self.taps.iter_mut().zip(near).zip(next) {
            *tap = a + (b - a) * part;
        }
        self.from = whole + 1 - self.half;
        true
    }

    /// Channel `c` of the frame `load` readied; silence for one the input hasn't.
    pub fn sample(&self, c: usize) -> f32 {
        self.pending
            .get(c)
            .map_or(0.0, |pending| dot(&pending[self.from..], &self.taps))
    }

    /// The next output frame lies `frames` input frames further.
    pub fn advance(&mut self, frames: f64) {
        self.position += frames;
    }

    /// Lets go of the input no later output frame needs.
    pub fn trim(&mut self) {
        let done = (self.position as usize + 1)
            .saturating_sub(self.half)
            .min(self.pending[0].len());
        for pending in &mut self.pending {
            pending.drain(..done);
        }
        self.position -= done as f64;
        self.gone += done as u64;
    }

    /// Where the next output frame lies, in input frames since the first one fed.
    pub fn at(&self) -> f64 {
        self.position - self.half as f64 + self.gone as f64
    }

    /// Goes on from `at`, or from the oldest input still held if that is later; true when it is at `at`.
    pub fn seek(&mut self, at: f64) -> bool {
        let position = at + self.half as f64 - self.gone as f64;
        let oldest = self.half as f64 - 1.0;
        self.position = position.max(oldest);
        position >= oldest
    }

    /// Whether an output frame at `at` would have all its input.
    pub fn reaches(&self, at: f64) -> bool {
        let position = at + self.half as f64 - self.gone as f64;
        position as usize + self.half < self.pending[0].len()
    }

    /// Forgets all input: the next frame fed is the first again.
    pub fn restart(&mut self) {
        for pending in &mut self.pending {
            pending.clear();
            pending.resize(self.half, 0.0);
        }
        self.position = self.half as f64;
        self.gone = 0;
    }

    /// Input frames an output frame looks ahead.
    pub fn half(&self) -> usize {
        self.half
    }
}

/// The sum of the products, eight at a time so the compiler runs them side by side.
fn dot(input: &[f32], taps: &[f32]) -> f32 {
    let input = &input[..taps.len()];
    let ((xs, x_rest), (ys, y_rest)) = (input.as_chunks::<8>(), taps.as_chunks::<8>());
    let mut sums = [0.0f32; 8];
    for (x, y) in xs.iter().zip(ys) {
        for (sum, (x, y)) in sums.iter_mut().zip(x.iter().zip(y)) {
            *sum += x * y;
        }
    }
    let rest: f32 = x_rest.iter().zip(y_rest).map(|(x, y)| x * y).sum();
    sums.iter().sum::<f32>() + rest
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
        let mut resampler = SincResampler::new(2, from, 48_000.0);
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
        let mut resampler = SincResampler::new(2, 48_000.0, 16_000.0);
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
