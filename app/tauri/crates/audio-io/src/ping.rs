//! Round-trip latency by loopback ping: a short pseudo-random burst goes out on an output, the mixer loops it back
//! to an input, and cross-correlation finds where it arrived, to the sample.

/// Burst length and level: 255 samples of maximum-length sequence at -24 dBFS, quiet and still
/// easy to find under program material.
pub const BURST_LENGTH: usize = 255;
pub const BURST_LEVEL: f32 = 0.063;

/// A maximum-length sequence (8-bit LFSR) of ±`level`.
pub fn burst(level: f32) -> Box<[f32]> {
    let mut state: u8 = 0x5a;
    (0..BURST_LENGTH)
        .map(|_| {
            let bit = (state ^ (state >> 2) ^ (state >> 3) ^ (state >> 4)) & 1;
            state = (state >> 1) | (bit << 7);
            if state & 1 == 1 {
                level
            } else {
                -level
            }
        })
        .collect()
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Echo {
    /// Samples from sending the burst to hearing it back.
    pub delay: usize,
    /// Normalized correlation at the peak, 0-1: how sure the match is.
    pub confidence: f32,
    /// The burst came back upside down (a polarity flip on the way).
    pub inverted: bool,
}

/// Where `signal` appears in `capture`, if it clearly does.
pub fn find_echo(signal: &[f32], capture: &[f32]) -> Option<Echo> {
    if capture.len() < signal.len() {
        return None;
    }
    let signal_energy: f32 = signal.iter().map(|s| s * s).sum();
    let mut window_energy: f32 = capture[..signal.len()].iter().map(|s| s * s).sum();
    let mut best: Option<Echo> = None;
    for lag in 0..=capture.len() - signal.len() {
        if lag > 0 {
            let leaving = capture[lag - 1];
            let entering = capture[lag + signal.len() - 1];
            window_energy = (window_energy - leaving * leaving + entering * entering).max(0.0);
        }
        if window_energy <= signal_energy * 1e-4 {
            continue;
        }
        let dot: f32 = signal.iter().zip(&capture[lag..]).map(|(a, b)| a * b).sum();
        let confidence = dot.abs() / (signal_energy * window_energy).sqrt();
        if best.is_none_or(|b| confidence > b.confidence) {
            best = Some(Echo {
                delay: lag,
                confidence,
                inverted: dot < 0.0,
            });
        }
    }
    best.filter(|b| b.confidence >= 0.6)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_a_delayed_quieter_inverted_echo_under_noise() {
        let signal = burst(BURST_LEVEL);
        let mut capture = vec![0.0f32; 4800];
        let mut noise: u32 = 1;
        for sample in capture.iter_mut() {
            noise = noise.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            *sample = ((noise >> 9) as f32 / (1 << 23) as f32 - 0.5) * 0.004;
        }
        for (i, s) in signal.iter().enumerate() {
            capture[311 + i] -= s * 0.5;
        }
        let echo = find_echo(&signal, &capture).expect("echo");
        assert_eq!(echo.delay, 311);
        assert!(echo.inverted);
        assert!(echo.confidence > 0.9, "{}", echo.confidence);
    }

    #[test]
    fn silence_or_noise_alone_is_no_echo() {
        let signal = burst(BURST_LEVEL);
        assert_eq!(find_echo(&signal, &vec![0.0; 2000]), None);
        let noise: Vec<f32> = (0..2000)
            .map(|i| ((i * 7919 % 263) as f32 / 263.0 - 0.5) * 0.1)
            .collect();
        assert_eq!(find_echo(&signal, &noise), None);
    }

    #[test]
    fn the_burst_is_balanced() {
        let signal = burst(1.0);
        let sum: f32 = signal.iter().sum();
        assert!(sum.abs() <= 1.0, "an MLS has one more +1 than -1: {sum}");
    }
}
