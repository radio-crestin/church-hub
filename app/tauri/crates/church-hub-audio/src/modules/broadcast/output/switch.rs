//! The failover: which leg is on air, the mix or the backup, with an equal-power 10 ms crossfade between them.
//! A mix block that doesn't come in time switches to the backup at once. In `mix` mode an outage under a second
//! returns to the mix by itself after 5 s with no miss; a longer one waits for the operator. `backup` held by hand
//! stays on the backup. With no backup inputs there is nothing to switch to: only the late blocks are missed.

use std::f32::consts::FRAC_PI_2;

/// 10 ms blocks.
const SHORT_OUTAGE_BLOCKS: usize = 100;
const RETURN_AFTER_BLOCKS: usize = 500;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Leg {
    Mix,
    Backup,
}

impl Leg {
    pub fn word(self) -> &'static str {
        match self {
            Leg::Mix => "mix",
            Leg::Backup => "backup",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Change {
    FailedOver,
    Returned,
    ByHand(Leg),
}

pub struct Switch {
    pub leg: Leg,
    hand: bool,
    has_backup: bool,
    /// 0: all mix, 1: all backup.
    fade: f32,
    step: f32,
    missing: usize,
    /// The last outage's length in blocks (0: none pending a return).
    outage: usize,
    steady: usize,
}

impl Switch {
    pub fn new(sample_rate: f32, hand: bool, has_backup: bool) -> Self {
        let leg = if hand { Leg::Backup } else { Leg::Mix };
        Self {
            leg,
            hand,
            has_backup,
            fade: if hand { 1.0 } else { 0.0 },
            step: 1.0 / (0.01 * sample_rate),
            missing: 0,
            outage: 0,
            steady: 0,
        }
    }

    /// The operator's choice: `backup` holds the backup leg, `mix` goes back to the mix (and its automatic
    /// failover).
    pub fn set_hand(&mut self, backup: bool) -> Option<Change> {
        self.hand = backup;
        self.outage = 0;
        let leg = if backup { Leg::Backup } else { Leg::Mix };
        if leg == self.leg {
            return None;
        }
        self.leg = leg;
        Some(Change::ByHand(leg))
    }

    /// Mixes one block (interleaved stereo) into `out`: `mix` is None when its block didn't come in time.
    pub fn block(
        &mut self,
        mix: Option<&[f32]>,
        backup: &[f32],
        out: &mut [f32],
    ) -> Option<Change> {
        let change = self.follow(mix.is_some());
        let is_mix = self.leg == Leg::Mix && mix.is_some();
        let target = if is_mix { 0.0 } else { 1.0 };
        for (f, frame) in out.as_chunks_mut::<2>().0.iter_mut().enumerate() {
            if self.fade != target {
                self.fade = if self.fade < target {
                    (self.fade + self.step).min(target)
                } else {
                    (self.fade - self.step).max(target)
                };
            }
            let (m, b) = if self.fade == 0.0 {
                (1.0, 0.0)
            } else if self.fade == 1.0 {
                (0.0, 1.0)
            } else {
                ((self.fade * FRAC_PI_2).cos(), (self.fade * FRAC_PI_2).sin())
            };
            for (c, sample) in frame.iter_mut().enumerate() {
                let x = mix.map_or(0.0, |mix| mix[2 * f + c]);
                *sample = x * m + backup[2 * f + c] * b;
            }
        }
        change
    }

    fn follow(&mut self, came: bool) -> Option<Change> {
        if !came {
            self.missing += 1;
            self.steady = 0;
            if self.leg == Leg::Mix && self.has_backup {
                self.leg = Leg::Backup;
                return Some(Change::FailedOver);
            }
            return None;
        }
        if self.missing > 0 {
            self.outage = self.missing;
            self.missing = 0;
        }
        self.steady += 1;
        let short = self.outage > 0 && self.outage < SHORT_OUTAGE_BLOCKS;
        if self.leg == Leg::Backup && !self.hand && short && self.steady >= RETURN_AFTER_BLOCKS {
            self.leg = Leg::Mix;
            self.outage = 0;
            return Some(Change::Returned);
        }
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(switch: &mut Switch, came: bool) -> (Option<Change>, Vec<f32>) {
        let mix = vec![1.0f32; 960];
        let backup = vec![0.5f32; 960];
        let mut out = vec![0.0; 960];
        let change = switch.block(came.then_some(&mix[..]), &backup, &mut out);
        (change, out)
    }

    #[test]
    fn a_late_block_fails_over_and_a_short_outage_returns_after_5_s() {
        let mut s = Switch::new(48_000.0, false, true);
        assert_eq!(run(&mut s, true).1[0], 1.0);
        assert_eq!(run(&mut s, false).0, Some(Change::FailedOver));
        let (_, out) = run(&mut s, true);
        assert!(
            (out[958] - 0.5).abs() < 1e-3,
            "a 10 ms crossfade reaches the backup in one block: {}",
            out[958]
        );
        for _ in 0..498 {
            assert_eq!(run(&mut s, true).0, None);
        }
        assert_eq!(run(&mut s, true).0, Some(Change::Returned));
    }

    #[test]
    fn with_no_backup_only_the_late_blocks_are_missed() {
        let silence = [0.0f32; 960];
        let mix = [1.0f32; 960];
        let mut out = [0.0f32; 960];
        let mut s = Switch::new(48_000.0, false, false);
        s.block(Some(&mix), &silence, &mut out);
        // Longer than a backup would wait for the operator.
        for _ in 0..150 {
            assert_eq!(s.block(None, &silence, &mut out), None);
            assert_eq!(out, silence);
        }
        assert_eq!(s.block(Some(&mix), &silence, &mut out), None);
        assert!(out[0] < 0.01, "the mix comes back softly: {}", out[0]);
        assert_eq!(s.block(Some(&mix), &silence, &mut out), None);
        assert_eq!(out, mix);
        assert_eq!(s.leg, Leg::Mix);
    }

    #[test]
    fn a_long_outage_and_a_hand_hold_wait_for_the_operator() {
        let mut s = Switch::new(48_000.0, false, true);
        for _ in 0..150 {
            run(&mut s, false);
        }
        for _ in 0..600 {
            assert_eq!(run(&mut s, true).0, None);
        }
        assert_eq!(s.leg, Leg::Backup);
        assert_eq!(s.set_hand(false), Some(Change::ByHand(Leg::Mix)));
        assert_eq!(s.set_hand(true), Some(Change::ByHand(Leg::Backup)));
        run(&mut s, false);
        for _ in 0..600 {
            assert_eq!(run(&mut s, true).0, None, "held by hand");
        }
    }
}
