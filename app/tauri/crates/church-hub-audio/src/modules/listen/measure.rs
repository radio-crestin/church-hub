//! What a listen measures while it reads the loop: per channel its peak, RMS, crest factor, noise floor (the quietest
//! tenth of its 100 ms windows) and an octave-band spectrum; for two channels, their correlation and balance.

use serde::Serialize;

/// Octave band centres, 31.5 Hz to 16 kHz; the ones too close to Nyquist are left out.
const OCTAVES: [f32; 10] = [
    31.5, 63.0, 125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];
/// The level silence reads as.
pub const FLOOR_DB: f32 = -120.0;

fn db(power: f64) -> f32 {
    if power <= 0.0 {
        FLOOR_DB
    } else {
        ((10.0 * power.log10()) as f32).max(FLOOR_DB)
    }
}

/// One decimal, as f64 so the JSON says 0.9 and not 0.8999999761581421.
fn round1(v: f32) -> f64 {
    (f64::from(v) * 10.0).round() / 10.0
}

/// An RBJ band-pass (0 dB peak), one octave wide.
struct BandPass {
    b0: f32,
    b2: f32,
    a1: f32,
    a2: f32,
    x1: f32,
    x2: f32,
    y1: f32,
    y2: f32,
    power: f64,
}

impl BandPass {
    fn new(centre: f32, sample_rate: u32) -> Self {
        let w = 2.0 * std::f32::consts::PI * centre / sample_rate as f32;
        let alpha = w.sin() / (2.0 * std::f32::consts::SQRT_2);
        let a0 = 1.0 + alpha;
        Self {
            b0: alpha / a0,
            b2: -alpha / a0,
            a1: -2.0 * w.cos() / a0,
            a2: (1.0 - alpha) / a0,
            x1: 0.0,
            x2: 0.0,
            y1: 0.0,
            y2: 0.0,
            power: 0.0,
        }
    }

    fn feed(&mut self, x: f32) {
        let y = self.b0 * x + self.b2 * self.x2 - self.a1 * self.y1 - self.a2 * self.y2;
        self.x2 = self.x1;
        self.x1 = x;
        self.y2 = self.y1;
        self.y1 = y;
        self.power += (y as f64) * (y as f64);
    }
}

struct Channel {
    peak: f32,
    power: f64,
    window_power: f64,
    window_frames: usize,
    windows: Vec<f32>,
    bands: Vec<(f32, BandPass)>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Band {
    pub hz: f32,
    pub db: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChannelLevels {
    pub peak_dbfs: f64,
    pub rms_dbfs: f64,
    pub crest_db: f64,
    pub noise_floor_dbfs: f64,
    /// Each octave's level against the whole channel's (dB): the shape, not the loudness.
    pub bands: Vec<Band>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stereo {
    /// +1 the same on both sides (mono), 0 unrelated, -1 out of phase.
    pub correlation: f64,
    /// Left's RMS against right's (dB): positive leans left.
    pub balance_db: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Levels {
    pub seconds: f64,
    pub channels: Vec<ChannelLevels>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stereo: Option<Stereo>,
}

pub struct Measure {
    sample_rate: u32,
    window: usize,
    frames: u64,
    channels: Vec<Channel>,
    cross: f64,
}

impl Measure {
    pub fn new(channels: usize, sample_rate: u32) -> Self {
        let nyquist = sample_rate as f32 / 2.0;
        Self {
            sample_rate,
            window: (sample_rate / 10).max(1) as usize,
            frames: 0,
            cross: 0.0,
            channels: (0..channels)
                .map(|_| Channel {
                    peak: 0.0,
                    power: 0.0,
                    window_power: 0.0,
                    window_frames: 0,
                    windows: Vec::new(),
                    bands: OCTAVES
                        .iter()
                        .filter(|hz| **hz * 1.41 < nyquist * 0.95)
                        .map(|hz| (*hz, BandPass::new(*hz, sample_rate)))
                        .collect(),
                })
                .collect(),
        }
    }

    /// Feeds interleaved frames, as a tap hands them over.
    pub fn feed(&mut self, interleaved: &[f32]) {
        let width = self.channels.len().max(1);
        for frame in interleaved.chunks_exact(width) {
            for (c, x) in frame.iter().enumerate() {
                let ch = &mut self.channels[c];
                ch.peak = ch.peak.max(x.abs());
                let p = (*x as f64) * (*x as f64);
                ch.power += p;
                ch.window_power += p;
                ch.window_frames += 1;
                if ch.window_frames == self.window {
                    ch.windows.push(db(ch.window_power / self.window as f64));
                    ch.window_power = 0.0;
                    ch.window_frames = 0;
                }
                for (_, band) in ch.bands.iter_mut() {
                    band.feed(*x);
                }
            }
            if width == 2 {
                self.cross += (frame[0] as f64) * (frame[1] as f64);
            }
            self.frames += 1;
        }
    }

    pub fn levels(&self) -> Levels {
        let n = self.frames.max(1) as f64;
        let channels: Vec<ChannelLevels> = self
            .channels
            .iter()
            .map(|ch| {
                let rms = db(ch.power / n);
                let peak = if ch.peak > 0.0 {
                    (20.0 * ch.peak.log10()).max(FLOOR_DB)
                } else {
                    FLOOR_DB
                };
                let mut windows = ch.windows.clone();
                windows.sort_by(|a, b| a.total_cmp(b));
                let floor = windows.get(windows.len() / 10).copied().unwrap_or(rms);
                ChannelLevels {
                    peak_dbfs: round1(peak),
                    rms_dbfs: round1(rms),
                    crest_db: round1(if rms <= FLOOR_DB { 0.0 } else { peak - rms }),
                    noise_floor_dbfs: round1(floor),
                    bands: ch
                        .bands
                        .iter()
                        .map(|(hz, band)| Band {
                            hz: *hz,
                            db: round1(if ch.power > 0.0 {
                                db(band.power / n) - rms
                            } else {
                                FLOOR_DB
                            }),
                        })
                        .collect(),
                }
            })
            .collect();
        let stereo = (self.channels.len() == 2).then(|| {
            let (l, r) = (self.channels[0].power, self.channels[1].power);
            let denominator = (l * r).sqrt();
            Stereo {
                correlation: if denominator > 0.0 {
                    (self.cross / denominator * 100.0).round() / 100.0
                } else {
                    0.0
                },
                balance_db: round1(db(l / n) - db(r / n)),
            }
        });
        Levels {
            seconds: round1(self.frames as f32 / self.sample_rate as f32),
            channels,
            stereo,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sine(hz: f32, amplitude: f32, seconds: f32, rate: u32) -> Vec<f32> {
        (0..(seconds * rate as f32) as usize)
            .map(|i| amplitude * (2.0 * std::f32::consts::PI * hz * i as f32 / rate as f32).sin())
            .collect()
    }

    #[test]
    fn a_sine_reads_its_peak_rms_and_band() {
        let mut m = Measure::new(1, 48_000);
        m.feed(&sine(1000.0, 0.5, 1.0, 48_000));
        let levels = m.levels();
        let ch = &levels.channels[0];
        assert!((ch.peak_dbfs - -6.0).abs() < 0.2, "{ch:?}");
        assert!((ch.rms_dbfs - -9.0).abs() < 0.2, "{ch:?}");
        assert!((ch.crest_db - 3.0).abs() < 0.3, "{ch:?}");
        let loudest = ch
            .bands
            .iter()
            .max_by(|a, b| a.db.total_cmp(&b.db))
            .unwrap();
        assert_eq!(loudest.hz, 1000.0);
        assert_eq!(levels.seconds, 1.0);
    }

    #[test]
    fn silence_reads_as_the_floor_and_two_channels_compare() {
        let mut m = Measure::new(2, 48_000);
        let l = sine(440.0, 0.5, 0.5, 48_000);
        let stereo: Vec<f32> = l.iter().flat_map(|x| [*x, *x * 0.5]).collect();
        m.feed(&stereo);
        let levels = m.levels();
        let s = levels.stereo.unwrap();
        assert_eq!(s.correlation, 1.0);
        assert!((s.balance_db - 6.0).abs() < 0.2, "{s:?}");

        let mut quiet = Measure::new(1, 48_000);
        quiet.feed(&vec![0.0; 4800]);
        assert_eq!(quiet.levels().channels[0].peak_dbfs, f64::from(FLOOR_DB));
    }
}
