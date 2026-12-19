//! Level followers for dynamics: attack/release smoothing, a sliding minimum and a box filter
//! (the lookahead limiter's gain path).

/// The one-pole coefficient that gets ~63% of the way in `seconds`.
#[inline]
pub fn coefficient(seconds: f32, sample_rate: f32) -> f32 {
    if seconds <= 0.0 {
        0.0
    } else {
        (-1.0 / (seconds * sample_rate)).exp()
    }
}

/// Follows a level up at the attack rate and down at the release rate.
#[derive(Debug, Clone, Copy, Default)]
pub struct Follower {
    attack: f32,
    release: f32,
    pub value: f32,
}

impl Follower {
    pub fn set(&mut self, attack_seconds: f32, release_seconds: f32, sample_rate: f32) {
        self.attack = coefficient(attack_seconds, sample_rate);
        self.release = coefficient(release_seconds, sample_rate);
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        let c = if x > self.value { self.attack } else { self.release };
        self.value = x + (self.value - x) * c;
        self.value
    }
}

/// The smallest of the last `length` values, in O(1) amortised: a monotonic queue in a ring
/// allocated up front.
#[derive(Default)]
pub struct SlidingMin {
    values: Vec<f32>,
    stamps: Vec<u64>,
    head: usize,
    len: usize,
    length: u64,
    now: u64,
}

impl SlidingMin {
    pub fn new(length: usize) -> Self {
        let capacity = length.max(1) + 1;
        Self { values: vec![0.0; capacity], stamps: vec![0; capacity], head: 0, len: 0, length: length.max(1) as u64, now: 0 }
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        let capacity = self.values.len();
        // Drop larger values from the back: they can never be the minimum again.
        while self.len > 0 {
            let back = (self.head + self.len - 1) % capacity;
            if self.values[back] >= x {
                self.len -= 1;
            } else {
                break;
            }
        }
        let slot = (self.head + self.len) % capacity;
        self.values[slot] = x;
        self.stamps[slot] = self.now;
        self.len += 1;
        // Drop the front once it has left the window.
        while self.stamps[self.head] + self.length <= self.now {
            self.head = (self.head + 1) % capacity;
            self.len -= 1;
        }
        self.now += 1;
        self.values[self.head]
    }

    pub fn reset(&mut self) {
        self.len = 0;
        self.head = 0;
    }
}

/// The mean of the last `length` values (a running sum, kept in f64 so it doesn't drift).
#[derive(Default)]
pub struct BoxFilter {
    ring: Vec<f32>,
    position: usize,
    sum: f64,
}

impl BoxFilter {
    pub fn new(length: usize, initial: f32) -> Self {
        let length = length.max(1);
        Self { ring: vec![initial; length], position: 0, sum: initial as f64 * length as f64 }
    }

    #[inline]
    pub fn process(&mut self, x: f32) -> f32 {
        self.sum += x as f64 - self.ring[self.position] as f64;
        self.ring[self.position] = x;
        self.position += 1;
        if self.position == self.ring.len() {
            self.position = 0;
        }
        (self.sum / self.ring.len() as f64) as f32
    }

    pub fn reset(&mut self, value: f32) {
        self.ring.fill(value);
        self.sum = value as f64 * self.ring.len() as f64;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_sliding_min_holds_a_dip_for_its_window() {
        let mut min = SlidingMin::new(4);
        let input = [1.0, 0.5, 1.0, 1.0, 1.0, 1.0, 0.8, 1.0];
        let out: Vec<f32> = input.iter().map(|&x| min.process(x)).collect();
        assert_eq!(out, vec![1.0, 0.5, 0.5, 0.5, 0.5, 1.0, 0.8, 0.8]);
    }

    #[test]
    fn the_box_filter_averages_its_window() {
        let mut filter = BoxFilter::new(4, 1.0);
        let out: Vec<f32> = [0.0; 5].iter().map(|&x| filter.process(x)).collect();
        assert_eq!(out, vec![0.75, 0.5, 0.25, 0.0, 0.0]);
    }
}
