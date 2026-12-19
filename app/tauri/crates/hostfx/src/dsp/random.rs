//! Cheap randomness for modulation: a xorshift generator and a smooth random wander.

#[derive(Debug, Clone, Copy)]
pub struct Rng(u32);

impl Rng {
    pub fn new(seed: u32) -> Self {
        Self(seed.max(1))
    }

    #[inline]
    pub fn next_u32(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }

    /// Uniform in [-1, 1).
    #[inline]
    pub fn next_bipolar(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 * (2.0 / (1u32 << 24) as f32) - 1.0
    }

    /// Uniform in [0, 1).
    #[inline]
    pub fn next_unit(&mut self) -> f32 {
        (self.next_u32() >> 8) as f32 / (1u32 << 24) as f32
    }
}

/// A value that wanders smoothly between random points in [-1, 1], one every `1/rate` seconds
/// (smoothstep between them): the slow drift of a doubled voice or a tape transport.
#[derive(Debug, Clone, Copy)]
pub struct Wander {
    rng: Rng,
    from: f32,
    to: f32,
    phase: f32,
}

impl Default for Wander {
    fn default() -> Self {
        Self::new(1)
    }
}

impl Wander {
    pub fn new(seed: u32) -> Self {
        let mut rng = Rng::new(seed);
        let to = rng.next_bipolar();
        Self { rng, from: 0.0, to, phase: 0.0 }
    }

    #[inline]
    pub fn next(&mut self, step: f32) -> f32 {
        self.phase += step;
        if self.phase >= 1.0 {
            self.phase -= 1.0;
            self.from = self.to;
            self.to = self.rng.next_bipolar();
        }
        let t = self.phase * self.phase * (3.0 - 2.0 * self.phase);
        self.from + (self.to - self.from) * t
    }
}

/// A sine LFO kept as a rotating phasor (no `sin` per sample).
#[derive(Debug, Clone, Copy)]
pub struct Lfo {
    cos: f32,
    sin: f32,
    renormalize: u32,
}

impl Default for Lfo {
    fn default() -> Self {
        Self::new(0.0)
    }
}

impl Lfo {
    pub fn new(phase: f32) -> Self {
        Self { cos: phase.cos(), sin: phase.sin(), renormalize: 0 }
    }

    /// The step for a rate, worked out once per block: (sin, cos) of the radians per sample.
    pub fn step(radians: f32) -> (f32, f32) {
        radians.sin_cos()
    }

    /// Advances by `step` (from `Lfo::step`) and returns the sine and cosine.
    #[inline]
    pub fn next(&mut self, step: (f32, f32)) -> (f32, f32) {
        let (s, c) = step;
        let (cos, sin) = (self.cos * c - self.sin * s, self.sin * c + self.cos * s);
        self.renormalize += 1;
        if self.renormalize >= 1024 {
            self.renormalize = 0;
            let norm = 1.0 / (cos * cos + sin * sin).sqrt();
            (self.cos, self.sin) = (cos * norm, sin * norm);
        } else {
            (self.cos, self.sin) = (cos, sin);
        }
        (self.sin, self.cos)
    }
}
