//! A delay line with integer and interpolated reads.

/// A power-of-two ring of past samples. Read before writing: `read(d)` is the sample written `d`
/// writes ago (`d >= 1`).
#[derive(Default)]
pub struct DelayLine {
    buffer: Vec<f32>,
    mask: usize,
    write: usize,
}

impl DelayLine {
    /// Room for delays up to `max_delay` samples (plus the interpolator's neighbours).
    pub fn new(max_delay: usize) -> Self {
        let size = (max_delay + 4).next_power_of_two();
        Self { buffer: vec![0.0; size], mask: size - 1, write: 0 }
    }

    /// The longest delay `read_cubic` can use.
    pub fn capacity(&self) -> usize {
        self.buffer.len().saturating_sub(4)
    }

    #[inline]
    pub fn write(&mut self, x: f32) {
        self.buffer[self.write] = x;
        self.write = (self.write + 1) & self.mask;
    }

    #[inline]
    pub fn read(&self, delay: usize) -> f32 {
        self.buffer[self.write.wrapping_sub(delay) & self.mask]
    }

    /// A fractional delay (`delay >= 2`), cubic Hermite interpolated: smooth enough to modulate
    /// (chorus, delay-time glides) without the dulling of linear interpolation.
    #[inline]
    pub fn read_cubic(&self, delay: f32) -> f32 {
        let delay = delay.max(2.0);
        let whole = delay as usize;
        let t = delay - whole as f32;
        let x0 = self.read(whole - 1);
        let x1 = self.read(whole);
        let x2 = self.read(whole + 1);
        let x3 = self.read(whole + 2);
        let c1 = 0.5 * (x2 - x0);
        let c2 = x0 - 2.5 * x1 + 2.0 * x2 - 0.5 * x3;
        let c3 = 0.5 * (x3 - x0) + 1.5 * (x1 - x2);
        ((c3 * t + c2) * t + c1) * t + x1
    }

    pub fn clear(&mut self) {
        self.buffer.fill(0.0);
    }
}

/// A Schroeder allpass around a delay line: diffuses without colouring the spectrum.
#[derive(Default)]
pub struct Allpass {
    line: DelayLine,
    delay: usize,
}

impl Allpass {
    pub fn new(delay: usize, max_modulation: usize) -> Self {
        Self { line: DelayLine::new(delay + max_modulation + 2), delay: delay.max(1) }
    }

    #[inline]
    pub fn process(&mut self, x: f32, gain: f32) -> f32 {
        let delayed = self.line.read(self.delay);
        let v = x - gain * delayed;
        self.line.write(v);
        delayed + gain * v
    }

    /// The same with the delay moved by `offset` samples (modulated tank allpasses).
    #[inline]
    pub fn process_modulated(&mut self, x: f32, gain: f32, offset: f32) -> f32 {
        let delayed = self.line.read_cubic(self.delay as f32 + offset);
        let v = x - gain * delayed;
        self.line.write(v);
        delayed + gain * v
    }

    /// The sample `d` writes ago inside the allpass (Dattorro's output taps read these).
    #[inline]
    pub fn tap(&self, d: usize) -> f32 {
        self.line.read(d.max(1))
    }

    pub fn clear(&mut self) {
        self.line.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_was_written_that_many_samples_ago() {
        let mut line = DelayLine::new(10);
        for i in 0..20 {
            line.write(i as f32);
        }
        assert_eq!(line.read(1), 19.0);
        assert_eq!(line.read(5), 15.0);
        assert!((line.read_cubic(5.0) - 15.0).abs() < 1e-6);
        assert!((line.read_cubic(5.5) - 14.5).abs() < 1e-5, "a ramp interpolates exactly");
    }

    #[test]
    fn an_allpass_keeps_the_energy_of_an_impulse() {
        let mut allpass = Allpass::new(37, 0);
        let energy: f32 = (0..20_000).map(|i| allpass.process(if i == 0 { 1.0 } else { 0.0 }, 0.6)).map(|y| y * y).sum();
        assert!((energy - 1.0).abs() < 1e-3, "energy {energy}");
    }
}
