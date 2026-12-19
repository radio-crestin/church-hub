//! Filters on the trapezoidal-integrator (TPT) designs of Andrew Simper (Cytomic, "Linear
//! Trapezoidal Integrated SVF", 2013) and Vadim Zavalishin ("The Art of VA Filter Design"): they
//! stay stable and click-free when their frequency moves every few samples.

use std::f32::consts::PI;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum SvfMode {
    LowPass,
    HighPass,
    BandPass,
    /// A peak or dip of `gain_db`.
    Bell,
    LowShelf,
    HighShelf,
}

/// Zero below -600 dB. With denormals flushed (as the audio thread runs), an integrator whose
/// tiny update underflows to zero would otherwise hold its last value forever: a DC offset that a
/// reverb then circulates.
#[inline]
fn settle(state: f32) -> f32 {
    if state.abs() < 1e-30 {
        0.0
    } else {
        state
    }
}

/// A two-pole state-variable filter.
#[derive(Debug, Clone, Copy, Default)]
pub struct Svf {
    a1: f32,
    a2: f32,
    a3: f32,
    m0: f32,
    m1: f32,
    m2: f32,
    ic1: f32,
    ic2: f32,
}

impl Svf {
    pub fn new(mode: SvfMode, frequency: f32, q: f32, gain_db: f32, sample_rate: f32) -> Self {
        let mut filter = Self::default();
        filter.set(mode, frequency, q, gain_db, sample_rate);
        filter
    }

    /// New coefficients; the state is kept, so a moving frequency doesn't click.
    pub fn set(&mut self, mode: SvfMode, frequency: f32, q: f32, gain_db: f32, sample_rate: f32) {
        let frequency = frequency.clamp(5.0, sample_rate * 0.49);
        let a = 10f32.powf(gain_db / 40.0);
        let mut g = (PI * frequency / sample_rate).tan();
        let mut k = 1.0 / q.max(0.05);
        let (m0, m1, m2);
        match mode {
            SvfMode::LowPass => (m0, m1, m2) = (0.0, 0.0, 1.0),
            SvfMode::HighPass => (m0, m1, m2) = (1.0, -k, -1.0),
            SvfMode::BandPass => (m0, m1, m2) = (0.0, k, 0.0),
            SvfMode::Bell => {
                k /= a;
                (m0, m1, m2) = (1.0, k * (a * a - 1.0), 0.0);
            }
            SvfMode::LowShelf => {
                g /= a.sqrt();
                (m0, m1, m2) = (1.0, k * (a - 1.0), a * a - 1.0);
            }
            SvfMode::HighShelf => {
                g *= a.sqrt();
                (m0, m1, m2) = (a * a, k * (1.0 - a) * a, 1.0 - a * a);
            }
        }
        self.a1 = 1.0 / (1.0 + g * (g + k));
        self.a2 = g * self.a1;
        self.a3 = g * self.a2;
        (self.m0, self.m1, self.m2) = (m0, m1, m2);
    }

    /// The response as (a1, a2, a3, m0, m1, m2): the broadcast strips run it eight channels at a time.
    pub fn coefficients(&self) -> [f32; 6] {
        [self.a1, self.a2, self.a3, self.m0, self.m1, self.m2]
    }

    /// Takes another filter's response, keeping this one's state (filters that move together).
    #[inline]
    pub fn copy_coefficients(&mut self, from: &Svf) {
        (self.a1, self.a2, self.a3, self.m0, self.m1, self.m2) = (from.a1, from.a2, from.a3, from.m0, from.m1, from.m2);
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        let v3 = x - self.ic2;
        let v1 = self.a1 * self.ic1 + self.a2 * v3;
        let v2 = self.ic2 + self.a2 * self.ic1 + self.a3 * v3;
        self.ic1 = settle(2.0 * v1 - self.ic1);
        self.ic2 = settle(2.0 * v2 - self.ic2);
        self.m0 * x + self.m1 * v1 + self.m2 * v2
    }

    pub fn reset(&mut self) {
        self.ic1 = 0.0;
        self.ic2 = 0.0;
    }
}

/// A one-pole low-pass (and its complementary high-pass).
#[derive(Debug, Clone, Copy, Default)]
pub struct OnePole {
    g: f32,
    state: f32,
}

impl OnePole {
    pub fn new(frequency: f32, sample_rate: f32) -> Self {
        let mut filter = Self::default();
        filter.set(frequency, sample_rate);
        filter
    }

    pub fn set(&mut self, frequency: f32, sample_rate: f32) {
        let g = (PI * frequency.clamp(1.0, sample_rate * 0.49) / sample_rate).tan();
        self.g = g / (1.0 + g);
    }

    #[inline]
    pub fn low_pass(&mut self, x: f32) -> f32 {
        let v = (x - self.state) * self.g;
        let y = v + self.state;
        self.state = settle(y + v);
        y
    }

    #[inline]
    pub fn high_pass(&mut self, x: f32) -> f32 {
        x - self.low_pass(x)
    }

    pub fn reset(&mut self) {
        self.state = 0.0;
    }
}

/// Removes DC (an asymmetric saturator's offset) below ~5 Hz.
#[derive(Debug, Clone, Copy, Default)]
pub struct DcBlocker {
    filter: OnePole,
}

impl DcBlocker {
    pub fn new(sample_rate: f32) -> Self {
        Self { filter: OnePole::new(5.0, sample_rate) }
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        self.filter.high_pass(x)
    }

    pub fn reset(&mut self) {
        self.filter.reset();
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    /// Steady-state gain of `filter` at `frequency`, from a sine.
    pub fn gain_at(mut process: impl FnMut(f32) -> f32, frequency: f32, sample_rate: f32) -> f32 {
        let n = (sample_rate * 0.5) as usize;
        let mut peak = 0.0f32;
        for i in 0..n {
            let y = process((2.0 * PI * frequency * i as f32 / sample_rate).sin());
            if i > n / 2 {
                peak = peak.max(y.abs());
            }
        }
        peak
    }

    #[test]
    fn the_svf_modes_pass_and_stop_where_they_should() {
        let sr = 48_000.0;
        let mut lp = Svf::new(SvfMode::LowPass, 1000.0, 0.707, 0.0, sr);
        assert!((gain_at(|x| lp.process(x), 100.0, sr) - 1.0).abs() < 0.01);
        let mut lp = Svf::new(SvfMode::LowPass, 1000.0, 0.707, 0.0, sr);
        assert!(gain_at(|x| lp.process(x), 10_000.0, sr) < 0.02);
        let mut hp = Svf::new(SvfMode::HighPass, 1000.0, 0.707, 0.0, sr);
        assert!(gain_at(|x| hp.process(x), 100.0, sr) < 0.02);
        let mut bell = Svf::new(SvfMode::Bell, 3000.0, 1.0, 6.0, sr);
        assert!((gain_at(|x| bell.process(x), 3000.0, sr) - 2.0).abs() < 0.03);
        let mut shelf = Svf::new(SvfMode::HighShelf, 3000.0, 0.707, -6.0, sr);
        assert!((gain_at(|x| shelf.process(x), 15_000.0, sr) - 0.5).abs() < 0.03);
        let mut shelf = Svf::new(SvfMode::LowShelf, 200.0, 0.707, 6.0, sr);
        assert!((gain_at(|x| shelf.process(x), 30.0, sr) - 2.0).abs() < 0.05);
        let mut bp = Svf::new(SvfMode::BandPass, 5000.0, 2.0, 0.0, sr);
        assert!((gain_at(|x| bp.process(x), 5000.0, sr) - 1.0).abs() < 0.02);
    }

    #[test]
    fn the_one_pole_halves_the_power_at_its_frequency() {
        let sr = 48_000.0;
        let mut lp = OnePole::new(1000.0, sr);
        assert!((gain_at(|x| lp.low_pass(x), 1000.0, sr) - std::f32::consts::FRAC_1_SQRT_2).abs() < 0.01);
    }
}
