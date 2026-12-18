//! Absorption coefficients by octave band for common room materials, matched from free-text descriptions.

pub const BANDS: [f64; 6] = [125.0, 250.0, 500.0, 1000.0, 2000.0, 4000.0];

type Coefficients = [f64; 6];

/// (keywords, coefficients at BANDS); first match wins, so specific entries come first.
const MATERIALS: &[(&[&str], Coefficients)] = &[
    (&["bass trap"], [0.60, 0.90, 1.00, 1.00, 1.00, 1.00]),
    (
        &["acoustic panel", "absorber", "foam", "rockwool", "mineral wool", "fiberglass", "fibreglass"],
        [0.25, 0.65, 0.95, 0.95, 0.95, 0.95],
    ),
    (&["curtain", "drape", "velour"], [0.07, 0.31, 0.49, 0.75, 0.70, 0.60]),
    (&["rug", "carpet on underlay", "carpet on pad"], [0.08, 0.24, 0.57, 0.69, 0.71, 0.73]),
    (&["carpet"], [0.02, 0.06, 0.14, 0.37, 0.60, 0.65]),
    (&["sofa", "couch", "upholster", "cushion", "bed"], [0.35, 0.45, 0.57, 0.61, 0.59, 0.55]),
    (&["bookshelf", "bookcase", "books", "diffuser"], [0.20, 0.25, 0.30, 0.35, 0.40, 0.40]),
    (&["glass", "window", "mirror"], [0.35, 0.25, 0.18, 0.12, 0.07, 0.04]),
    (&["tile", "marble", "granite", "stone"], [0.01, 0.01, 0.01, 0.01, 0.02, 0.02]),
    (&["concrete", "screed"], [0.01, 0.01, 0.02, 0.02, 0.02, 0.03]),
    (&["brick"], [0.03, 0.03, 0.03, 0.04, 0.05, 0.07]),
    (&["plaster on masonry", "plastered brick", "plaster on brick"], [0.01, 0.02, 0.02, 0.03, 0.04, 0.05]),
    (&["drywall", "gypsum", "plasterboard", "sheetrock", "plaster"], [0.29, 0.10, 0.05, 0.04, 0.07, 0.09]),
    (&["wood floor", "parquet", "laminate", "floorboard", "hardwood"], [0.15, 0.11, 0.10, 0.07, 0.06, 0.07]),
    (
        &["wood", "timber", "panel", "door", "desk", "table", "cabinet", "osb", "mdf", "plywood"],
        [0.28, 0.22, 0.17, 0.09, 0.10, 0.11],
    ),
    (&["metal", "steel"], [0.05, 0.05, 0.05, 0.05, 0.05, 0.05]),
];

/// Unknown: painted drywall-like, a little bass absorption.
const DEFAULT: Coefficients = [0.15, 0.10, 0.08, 0.07, 0.07, 0.07];

pub fn coefficients(material: Option<&str>) -> Coefficients {
    let text = material.unwrap_or("").to_lowercase();
    MATERIALS
        .iter()
        .find(|(keywords, _)| keywords.iter().any(|k| text.contains(k)))
        .map_or(DEFAULT, |(_, values)| *values)
}

/// Fraction of the reflected sound scattered diffusely rather than mirrored (Steam Audio's ray tracing), matched like
/// the absorption; first match wins.
const SCATTERING: &[(&[&str], f64)] = &[
    (&["diffuser", "bookshelf", "bookcase", "books"], 0.6),
    (&["sofa", "couch", "upholster", "cushion", "bed", "curtain", "drape", "velour"], 0.4),
    (&["bass trap", "acoustic panel", "absorber", "foam", "rockwool", "mineral wool", "fiberglass", "fibreglass"], 0.2),
];

/// Flat walls, floors and furniture: mostly mirror-like.
const DEFAULT_SCATTERING: f64 = 0.1;

pub fn scattering(material: Option<&str>) -> f64 {
    let text = material.unwrap_or("").to_lowercase();
    SCATTERING.iter().find(|(keywords, _)| keywords.iter().any(|k| text.contains(k))).map_or(DEFAULT_SCATTERING, |(_, s)| *s)
}

/// Absorption coefficient at a frequency (log-interpolated between octave bands).
pub fn absorption(material: Option<&str>, band_hz: f64) -> f64 {
    let log_bands = BANDS.map(f64::log2);
    interp(band_hz.log2(), &log_bands, &coefficients(material))
}

/// Pressure reflection factor sqrt(1 - alpha).
pub fn reflection_factor(material: Option<&str>, band_hz: f64) -> f64 {
    (1.0 - absorption(material, band_hz)).max(0.0).sqrt()
}

/// numpy.interp: linear between the points, clamped to the end values outside them.
pub fn interp(x: f64, xs: &[f64], ys: &[f64]) -> f64 {
    let last = xs.len() - 1;
    if x <= xs[0] {
        return ys[0];
    }
    if x >= xs[last] {
        return ys[last];
    }
    let i = xs.partition_point(|&v| v <= x) - 1;
    let slope = (ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]);
    slope * (x - xs[i]) + ys[i]
}
