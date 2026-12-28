//! A channel's quiet level: what it hears when nobody is near it, as a histogram of its 2 s levels (1 dB bins from
//! −120 to 0 dB) that slowly forgets, read at its 10th percentile.

const BINS: usize = 121;
pub const QUANTILE: f32 = 0.1;

pub struct Floor {
    bins: [f32; BINS],
    weight: f32,
}

impl Floor {
    pub fn new() -> Self {
        Self {
            bins: [0.0; BINS],
            weight: 0.0,
        }
    }

    fn bin(db: f32) -> usize {
        (db.clamp(-120.0, 0.0) + 120.0).round() as usize
    }

    pub fn add(&mut self, db: f32, decay: f32) {
        for b in &mut self.bins {
            *b *= decay;
        }
        self.weight = self.weight * decay + 1.0;
        self.bins[Self::bin(db)] += 1.0;
    }

    /// Starts from a level heard on an earlier run, as if listened to for `weight` windows.
    pub fn seed(&mut self, db: f32, weight: f32) {
        self.bins[Self::bin(db)] += weight;
        self.weight += weight;
    }

    pub fn heard(&self) -> bool {
        self.weight > 0.0
    }

    pub fn quantile(&self, q: f32) -> f32 {
        let target = self.weight * q;
        let mut sum = 0.0;
        for (i, b) in self.bins.iter().enumerate() {
            sum += b;
            if sum >= target {
                return i as f32 - 120.0;
            }
        }
        0.0
    }
}
