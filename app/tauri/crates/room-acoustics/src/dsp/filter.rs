//! scipy.signal's Butterworth design in second-order sections (butter(..., output="sos")) and the filters
//! that run them: sosfilt, sosfiltfilt (odd padding, sosfilt_zi initial conditions) and lfilter.
//! The design follows scipy step by step (buttap, lp2xx_zpk, bilinear_zpk, zpk2sos with "nearest" pairing)
//! so the sections, and the filtered signals, match scipy to rounding.

use super::Complex64;

/// One biquad: [b0, b1, b2, a0, a1, a2].
pub type Section = [f64; 6];
pub type Sos = Vec<Section>;

/// Pass band of a Butterworth filter, in Hz.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Band {
    Lowpass(f64),
    Highpass(f64),
    Bandpass(f64, f64),
}

impl Band {
    /// "lowpass"/"highpass" with one corner frequency (the Python's btype strings).
    pub fn from_kind(kind: &str, freq_hz: f64) -> Option<Band> {
        match kind {
            "lowpass" | "low" => Some(Band::Lowpass(freq_hz)),
            "highpass" | "high" => Some(Band::Highpass(freq_hz)),
            _ => None,
        }
    }
}

struct Zpk {
    z: Vec<Complex64>,
    p: Vec<Complex64>,
    k: f64,
}

/// scipy.signal.butter(order, band, fs=fs, output="sos").
pub fn butter(order: usize, band: Band, fs: f64) -> Sos {
    // scipy designs at fs = 2 after normalising the corners to Nyquist.
    let internal_fs = 2.0;
    let warp = |f: f64| 2.0 * internal_fs * (std::f64::consts::PI * (2.0 * f / fs) / internal_fs).tan();
    let prototype = buttap(order);
    let analog = match band {
        Band::Lowpass(f) => lp2lp(prototype, warp(f)),
        Band::Highpass(f) => lp2hp(prototype, warp(f)),
        Band::Bandpass(lo, hi) => {
            let (lo, hi) = (warp(lo), warp(hi));
            lp2bp(prototype, (lo * hi).sqrt(), hi - lo)
        }
    };
    zpk2sos(bilinear(analog, internal_fs))
}

fn buttap(order: usize) -> Zpk {
    let n = order as f64;
    let p = (0..order)
        .map(|i| {
            let m = -(n - 1.0) + 2.0 * i as f64;
            -Complex64::new(0.0, std::f64::consts::PI * m / (2.0 * n)).exp()
        })
        .collect();
    Zpk { z: vec![], p, k: 1.0 }
}

fn relative_degree(zpk: &Zpk) -> usize {
    zpk.p.len() - zpk.z.len()
}

fn lp2lp(zpk: Zpk, wo: f64) -> Zpk {
    let degree = relative_degree(&zpk) as i32;
    Zpk { z: zpk.z.iter().map(|z| z * wo).collect(), p: zpk.p.iter().map(|p| p * wo).collect(), k: zpk.k * wo.powi(degree) }
}

fn lp2hp(zpk: Zpk, wo: f64) -> Zpk {
    let degree = relative_degree(&zpk);
    let prod_z: Complex64 = zpk.z.iter().map(|z| -z).product();
    let prod_p: Complex64 = zpk.p.iter().map(|p| -p).product();
    let mut z: Vec<Complex64> = zpk.z.iter().map(|z| wo / z).collect();
    z.extend(std::iter::repeat_n(Complex64::new(0.0, 0.0), degree));
    Zpk { z, p: zpk.p.iter().map(|p| wo / p).collect(), k: zpk.k * (prod_z / prod_p).re }
}

fn lp2bp(zpk: Zpk, wo: f64, bw: f64) -> Zpk {
    let degree = relative_degree(&zpk) as i32;
    let transform = |roots: &[Complex64]| -> Vec<Complex64> {
        let scaled: Vec<Complex64> = roots.iter().map(|r| r * (bw / 2.0)).collect();
        let root = |r: &Complex64| (r * r - wo * wo).sqrt();
        let plus = scaled.iter().map(|r| r + root(r));
        let minus = scaled.iter().map(|r| r - root(r));
        plus.chain(minus).collect()
    };
    let mut z = transform(&zpk.z);
    z.extend(std::iter::repeat_n(Complex64::new(0.0, 0.0), degree as usize));
    Zpk { z, p: transform(&zpk.p), k: zpk.k * bw.powi(degree) }
}

fn bilinear(zpk: Zpk, fs: f64) -> Zpk {
    let degree = relative_degree(&zpk);
    let fs2 = 2.0 * fs;
    let map = |r: &Complex64| (fs2 + r) / (fs2 - r);
    let mut z: Vec<Complex64> = zpk.z.iter().map(map).collect();
    z.extend(std::iter::repeat_n(Complex64::new(-1.0, 0.0), degree));
    let num: Complex64 = zpk.z.iter().map(|r| fs2 - r).product();
    let den: Complex64 = zpk.p.iter().map(|r| fs2 - r).product();
    Zpk { z, p: zpk.p.iter().map(map).collect(), k: zpk.k * (num / den).re }
}

fn is_real(c: &Complex64) -> bool {
    c.im == 0.0
}

/// scipy's _cplxreal: one of each conjugate pair (positive imaginary part) followed by the real roots.
fn cplxreal(roots: &[Complex64]) -> Vec<Complex64> {
    let tol = 100.0 * f64::EPSILON;
    let mut sorted = roots.to_vec();
    sorted.sort_by(|a, b| a.re.total_cmp(&b.re).then(a.im.abs().total_cmp(&b.im.abs())));
    let (real, complex): (Vec<Complex64>, Vec<Complex64>) = sorted.into_iter().partition(|z| z.im.abs() <= tol * z.norm());
    let positive: Vec<Complex64> = complex.iter().filter(|z| z.im > 0.0).copied().collect();
    let negative: Vec<Complex64> = complex.iter().filter(|z| z.im < 0.0).copied().collect();
    assert_eq!(positive.len(), negative.len(), "complex roots without conjugates");
    let mut out: Vec<Complex64> = positive.iter().zip(&negative).map(|(p, n)| (p + n.conj()) / 2.0).collect();
    out.extend(real.iter().map(|z| Complex64::new(z.re, 0.0)));
    out
}

/// Index of the root closest to the unit circle (the "worst" pole of a digital filter).
fn idx_worst(roots: &[Complex64]) -> usize {
    argmin(roots.iter().map(|p| (1.0 - p.norm()).abs()))
}

fn argmin(values: impl Iterator<Item = f64>) -> usize {
    let mut best = (0, f64::INFINITY);
    for (i, v) in values.enumerate() {
        if v < best.1 {
            best = (i, v);
        }
    }
    best.0
}

#[derive(PartialEq)]
enum Which {
    Real,
    Complex,
    Any,
}

/// scipy's _nearest_real_complex_idx.
fn nearest_idx(from: &[Complex64], to: Complex64, which: Which) -> usize {
    let mut order: Vec<usize> = (0..from.len()).collect();
    order.sort_by(|&a, &b| (from[a] - to).norm().total_cmp(&(from[b] - to).norm()));
    *order
        .iter()
        .find(|&&i| match which {
            Which::Any => true,
            Which::Real => is_real(&from[i]),
            Which::Complex => !is_real(&from[i]),
        })
        .expect("a matching root")
}

/// One section from up to two zeros and two poles (scipy's _single_zpksos).
fn single_section(z: &[Complex64], p: &[Complex64]) -> Section {
    let poly = |roots: &[Complex64]| -> Vec<f64> {
        let mut coeffs = vec![Complex64::new(1.0, 0.0)];
        for r in roots {
            let mut next = vec![Complex64::new(0.0, 0.0); coeffs.len() + 1];
            for (i, c) in coeffs.iter().enumerate() {
                next[i] += c;
                next[i + 1] -= c * r;
            }
            coeffs = next;
        }
        coeffs.iter().map(|c| c.re).collect()
    };
    let (b, a) = (poly(z), poly(p));
    let mut section = [0.0; 6];
    section[3 - b.len()..3].copy_from_slice(&b);
    section[6 - a.len()..6].copy_from_slice(&a);
    section
}

/// scipy.signal.zpk2sos with pairing="nearest" (digital).
fn zpk2sos(zpk: Zpk) -> Sos {
    let (mut z, mut p) = (zpk.z, zpk.p);
    let zero = Complex64::new(0.0, 0.0);
    while p.len() < z.len() {
        p.push(zero);
    }
    while z.len() < p.len() {
        z.push(zero);
    }
    let n_sections = p.len().div_ceil(2);
    if p.len() % 2 == 1 {
        p.push(zero);
        z.push(zero);
    }
    let mut z = cplxreal(&z);
    let mut p = cplxreal(&p);
    let mut sos = vec![[0.0; 6]; n_sections];
    for si in (0..n_sections).rev() {
        let p1 = p.remove(idx_worst(&p));
        let real_poles_left = p.iter().filter(|r| is_real(r)).count();
        if is_real(&p1) && real_poles_left == 0 {
            // Last remaining real pole.
            let z1 = z.remove(nearest_idx(&z, p1, Which::Real));
            sos[si] = single_section(&[z1, zero], &[p1, zero]);
        } else if p.len() + 1 == z.len() && !is_real(&p1) && real_poles_left == 1 && z.iter().filter(|r| is_real(r)).count() == 1 {
            // One real pole and one real zero left: pair this complex pole with a complex zero.
            let z1 = z.remove(nearest_idx(&z, p1, Which::Complex));
            sos[si] = single_section(&[z1, z1.conj()], &[p1, p1.conj()]);
        } else {
            let p2 = if is_real(&p1) {
                let real_idx: Vec<usize> = (0..p.len()).filter(|&i| is_real(&p[i])).collect();
                let worst = real_idx[idx_worst(&real_idx.iter().map(|&i| p[i]).collect::<Vec<_>>())];
                p.remove(worst)
            } else {
                p1.conj()
            };
            if z.is_empty() {
                sos[si] = single_section(&[], &[p1, p2]);
            } else {
                let z1 = z.remove(nearest_idx(&z, p1, Which::Any));
                if !is_real(&z1) {
                    sos[si] = single_section(&[z1, z1.conj()], &[p1, p2]);
                } else if !z.is_empty() {
                    let z2 = z.remove(nearest_idx(&z, p1, Which::Real));
                    sos[si] = single_section(&[z1, z2], &[p1, p2]);
                } else {
                    sos[si] = single_section(&[z1], &[p1, p2]);
                }
            }
        }
    }
    for v in &mut sos[0][..3] {
        *v *= zpk.k;
    }
    sos
}

/// scipy.signal.sosfilt with optional initial conditions per section; returns the output.
pub fn sosfilt_with(sos: &[Section], x: &[f64], zi: Option<&[[f64; 2]]>) -> Vec<f64> {
    let mut state: Vec<[f64; 2]> = match zi {
        Some(zi) => zi.to_vec(),
        None => vec![[0.0; 2]; sos.len()],
    };
    let sections: Vec<Section> = sos.iter().map(normalized).collect();
    x.iter()
        .map(|&input| {
            let mut v = input;
            for (s, z) in sections.iter().zip(state.iter_mut()) {
                let y = s[0] * v + z[0];
                z[0] = s[1] * v - s[4] * y + z[1];
                z[1] = s[2] * v - s[5] * y;
                v = y;
            }
            v
        })
        .collect()
}

fn normalized(s: &Section) -> Section {
    let a0 = s[3];
    [s[0] / a0, s[1] / a0, s[2] / a0, 1.0, s[4] / a0, s[5] / a0]
}

/// scipy.signal.sosfilt(sos, x).
pub fn sosfilt(sos: &[Section], x: &[f64]) -> Vec<f64> {
    sosfilt_with(sos, x, None)
}

/// scipy.signal.lfilter_zi for one biquad: the state of a step response's steady state.
fn biquad_zi(s: &Section) -> [f64; 2] {
    let s = normalized(s);
    let (b0, b1, b2, a1, a2) = (s[0], s[1], s[2], s[4], s[5]);
    // Solve (I - companion(a).T) zi = b[1:] - a[1:] * b[0].
    let rhs = [b1 - a1 * b0, b2 - a2 * b0];
    let z0 = (rhs[0] + rhs[1]) / (1.0 + a1 + a2);
    [z0, rhs[1] - a2 * z0]
}

/// scipy.signal.sosfilt_zi.
pub fn sosfilt_zi(sos: &[Section]) -> Vec<[f64; 2]> {
    let mut scale = 1.0;
    sos.iter()
        .map(|s| {
            let zi = biquad_zi(s);
            let out = [scale * zi[0], scale * zi[1]];
            scale *= (s[0] + s[1] + s[2]) / (s[3] + s[4] + s[5]);
            out
        })
        .collect()
}

/// Length of the odd extension scipy's sosfiltfilt uses by default.
pub fn sosfiltfilt_padlen(sos: &[Section]) -> usize {
    let zero_b2 = sos.iter().filter(|s| s[2] == 0.0).count();
    let zero_a2 = sos.iter().filter(|s| s[5] == 0.0).count();
    3 * (2 * sos.len() + 1 - zero_b2.min(zero_a2))
}

/// scipy.signal.sosfiltfilt(sos, x): forward-backward (zero-phase), odd extension of 3 * ntaps samples at both
/// ends, each pass started from the steady state for its first sample. Panics like scipy errors when x is not
/// longer than the padding; check with `sosfiltfilt_padlen` first if that can happen.
pub fn sosfiltfilt(sos: &[Section], x: &[f64]) -> Vec<f64> {
    let edge = sosfiltfilt_padlen(sos);
    assert!(x.len() > edge, "The length of the input vector x must be greater than padlen, which is {edge}.");
    let ext = odd_ext(x, edge);
    let zi = sosfilt_zi(sos);
    let scaled = |v: f64| zi.iter().map(|z| [z[0] * v, z[1] * v]).collect::<Vec<_>>();
    let forward = sosfilt_with(sos, &ext, Some(&scaled(ext[0])));
    let reversed: Vec<f64> = forward.iter().rev().copied().collect();
    let backward = sosfilt_with(sos, &reversed, Some(&scaled(reversed[0])));
    let mut y: Vec<f64> = backward.into_iter().rev().collect();
    y.truncate(y.len() - edge);
    y.drain(..edge);
    y
}

/// scipy's odd_ext: point-symmetric continuation of n samples about each end.
fn odd_ext(x: &[f64], n: usize) -> Vec<f64> {
    let (first, last) = (x[0], x[x.len() - 1]);
    let mut out = Vec::with_capacity(x.len() + 2 * n);
    out.extend((1..=n).rev().map(|i| 2.0 * first - x[i]));
    out.extend_from_slice(x);
    out.extend((1..=n).map(|i| 2.0 * last - x[x.len() - 1 - i]));
    out
}

/// scipy.signal.lfilter(b, a, x) (direct form II transposed, zero initial state).
pub fn lfilter(b: &[f64], a: &[f64], x: &[f64]) -> Vec<f64> {
    let n = b.len().max(a.len());
    let a0 = a[0];
    let coeff = |v: &[f64], i: usize| v.get(i).copied().unwrap_or(0.0) / a0;
    let (b, a): (Vec<f64>, Vec<f64>) = ((0..n).map(|i| coeff(b, i)).collect(), (0..n).map(|i| coeff(a, i)).collect());
    let mut z = vec![0.0; n];
    x.iter()
        .map(|&v| {
            let y = b[0] * v + z[0];
            for i in 1..n {
                z[i - 1] = b[i] * v + z[i] - a[i] * y;
            }
            y
        })
        .collect()
}
