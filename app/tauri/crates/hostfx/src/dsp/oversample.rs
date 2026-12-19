//! 4× oversampling for nonlinear effects (saturation): two cascaded linear-phase half-band FIR
//! stages each way, Kaiser-windowed (~90 dB stop band), run polyphase so half the taps are skipped.
//! Its latency is a whole number of samples, so a dry signal delayed by `LATENCY` lines up exactly.

use super::delay::DelayLine;

/// A half-band low-pass: `taps` are its even-indexed coefficients (the odd ones are zero but the
/// centre, which is 0.5); `M` places the centre at index `2M + 1`.
struct HalfBand {
    taps: Vec<f32>,
    m: usize,
}

impl HalfBand {
    /// `length` must be 4M + 3; `beta` is the Kaiser window's.
    fn design(length: usize, beta: f64) -> Self {
        assert_eq!(length % 4, 3);
        let centre = (length - 1) / 2;
        let i0_beta = bessel_i0(beta);
        let mut taps: Vec<f64> = (0..length)
            .step_by(2)
            .map(|j| {
                let x = (j as f64 - centre as f64) / 2.0;
                let sinc = (std::f64::consts::PI * x).sin() / (std::f64::consts::PI * x);
                let r = (j as f64 - centre as f64) / centre as f64;
                0.5 * sinc * bessel_i0(beta * (1.0 - r * r).max(0.0).sqrt()) / i0_beta
            })
            .collect();
        // The side taps sum to 0.5 so the filter passes DC at unity.
        let sum: f64 = taps.iter().sum();
        taps.iter_mut().for_each(|t| *t *= 0.5 / sum);
        Self { taps: taps.into_iter().map(|t| t as f32).collect(), m: (centre - 1) / 2 }
    }

    /// Samples of delay at the higher rate (the centre tap).
    fn delay(&self) -> usize {
        2 * self.m + 1
    }
}

fn bessel_i0(x: f64) -> f64 {
    let (mut sum, mut term, mut k) = (1.0, 1.0, 1.0);
    while term > 1e-12 * sum {
        term *= (x / (2.0 * k)) * (x / (2.0 * k));
        sum += term;
        k += 1.0;
    }
    sum
}

/// The last `taps.len()` inputs, newest first, readable as one slice (doubled ring).
struct History {
    data: Vec<f32>,
    position: usize,
    len: usize,
}

impl History {
    fn new(len: usize) -> Self {
        Self { data: vec![0.0; 2 * len], position: 0, len }
    }

    #[inline]
    fn push(&mut self, x: f32) -> &[f32] {
        self.position = if self.position == 0 { self.len - 1 } else { self.position - 1 };
        self.data[self.position] = x;
        self.data[self.position + self.len] = x;
        &self.data[self.position..self.position + self.len]
    }

    fn clear(&mut self) {
        self.data.fill(0.0);
    }
}

#[inline]
fn dot(a: &[f32], b: &[f32]) -> f32 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}

/// One sample in, two out at twice the rate.
struct Up2 {
    history: History,
}

impl Up2 {
    fn new(filter: &HalfBand) -> Self {
        Self { history: History::new(filter.taps.len()) }
    }

    #[inline]
    fn process(&mut self, filter: &HalfBand, x: f32) -> [f32; 2] {
        let window = self.history.push(x);
        [2.0 * dot(&filter.taps, window), window[filter.m]]
    }
}

/// Two samples in, one out at half the rate.
struct Down2 {
    even: History,
    odd: DelayLine,
}

impl Down2 {
    fn new(filter: &HalfBand) -> Self {
        Self { even: History::new(filter.taps.len()), odd: DelayLine::new(filter.m + 2) }
    }

    #[inline]
    fn process(&mut self, filter: &HalfBand, x: [f32; 2]) -> f32 {
        let window = self.even.push(x[0]);
        let y = dot(&filter.taps, window) + 0.5 * self.odd.read(filter.m + 1);
        self.odd.write(x[1]);
        y
    }
}

/// Runs a per-sample function at 4× the rate, one channel.
pub struct Oversampler4 {
    first: HalfBand,
    second: HalfBand,
    up1: Up2,
    up2: Up2,
    down2: Down2,
    down1: Down2,
    /// One sample at 2× so the total latency is whole at 1×.
    align: [f32; 1],
}

impl Default for Oversampler4 {
    fn default() -> Self {
        Self::new()
    }
}

impl Oversampler4 {
    /// Latency at the base rate, in samples.
    pub const LATENCY: usize = 43;

    pub fn new() -> Self {
        let first = HalfBand::design(71, 9.0);
        let second = HalfBand::design(31, 9.0);
        debug_assert_eq!(first.delay() + (2 * second.delay() + 2) / 4, Self::LATENCY);
        Self { up1: Up2::new(&first), up2: Up2::new(&second), down2: Down2::new(&second), down1: Down2::new(&first), first, second, align: [0.0] }
    }

    #[inline]
    pub fn process(&mut self, x: f32, mut f: impl FnMut(f32) -> f32) -> f32 {
        let [a, b] = self.up1.process(&self.first, x);
        let [a0, a1] = self.up2.process(&self.second, a);
        let [b0, b1] = self.up2.process(&self.second, b);
        let low = self.down2.process(&self.second, [f(a0), f(a1)]);
        let high = self.down2.process(&self.second, [f(b0), f(b1)]);
        let delayed = self.align[0];
        self.align[0] = high;
        self.down1.process(&self.first, [delayed, low])
    }

    pub fn reset(&mut self) {
        self.up1.history.clear();
        self.up2.history.clear();
        self.down1.even.clear();
        self.down1.odd.clear();
        self.down2.even.clear();
        self.down2.odd.clear();
        self.align = [0.0];
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::PI;

    #[test]
    fn a_linear_pass_is_the_input_delayed_by_the_latency() {
        let mut os = Oversampler4::new();
        let sr = 48_000.0;
        let input: Vec<f32> = (0..4000).map(|i| (2.0 * PI * 1000.0 * i as f32 / sr).sin() * 0.5).collect();
        let output: Vec<f32> = input.iter().map(|&x| os.process(x, |v| v)).collect();
        let worst = (1000..4000).map(|i| (output[i] - input[i - Oversampler4::LATENCY]).abs()).fold(0.0, f32::max);
        assert!(worst < 2e-3, "worst error {worst}");
    }

    #[test]
    fn passes_up_to_20_khz_flat() {
        let sr = 48_000.0;
        for f in [100.0, 10_000.0, 19_000.0] {
            let mut os = Oversampler4::new();
            let peak = (0..9600).map(|i| os.process((2.0 * PI * f * i as f32 / sr).sin(), |v| v)).skip(4800).fold(0.0f32, |m, y| m.max(y.abs()));
            assert!((peak - 1.0).abs() < 0.02, "{f} Hz: {peak}");
        }
    }
}
