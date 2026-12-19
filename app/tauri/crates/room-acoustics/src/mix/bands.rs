//! Third-octave bands (IEC 61260 base-ten centres, 25 Hz to 20 kHz) and a power spectrum's energy in each.

/// The bands' nominal centres, as engineers name them.
pub const CENTRES: [f64; 30] = [
    25.0, 31.5, 40.0, 50.0, 63.0, 80.0, 100.0, 125.0, 160.0, 200.0, 250.0, 315.0, 400.0, 500.0, 630.0, 800.0, 1000.0,
    1250.0, 1600.0, 2000.0, 2500.0, 3150.0, 4000.0, 5000.0, 6300.0, 8000.0, 10000.0, 12500.0, 16000.0, 20000.0,
];
pub const BANDS: usize = CENTRES.len();

/// Band k's exact centre: 1 kHz times 2^(n/3), n counted from the 1 kHz band (index 16).
fn exact_centre(k: usize) -> f64 {
    1000.0 * 2f64.powf((k as f64 - 16.0) / 3.0)
}

/// For each FFT bin (n-point, at `rate`), the band it falls in, if any.
pub fn bin_bands(n: usize, rate: u32) -> Vec<Option<usize>> {
    let edge = 2f64.powf(1.0 / 6.0);
    (0..=n / 2)
        .map(|bin| {
            let f = bin as f64 * rate as f64 / n as f64;
            (0..BANDS).find(|&k| f >= exact_centre(k) / edge && f < exact_centre(k) * edge)
        })
        .collect()
}

/// A power spectrum's energy per band (summed over its bins), using `bin_bands`' map.
pub fn band_power(power: &[f64], map: &[Option<usize>]) -> [f64; BANDS] {
    let mut bands = [0.0; BANDS];
    for (p, band) in power.iter().zip(map) {
        if let Some(k) = band {
            bands[*k] += p;
        }
    }
    bands
}

/// The band a frequency falls in, if any.
pub fn band_of(hz: f64) -> Option<usize> {
    let edge = 2f64.powf(1.0 / 6.0);
    (0..BANDS).find(|&k| hz >= exact_centre(k) / edge && hz < exact_centre(k) * edge)
}
