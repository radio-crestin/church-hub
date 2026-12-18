//! The numpy/scipy primitives the room acoustics need, ported so results match the Python to rounding:
//! FFTs, Butterworth filters, Hilbert transform, FFT convolution, peak finding, Nelder-Mead,
//! a few statistics, and a seeded Gaussian generator.

pub mod fft;
pub mod filter;
pub mod nelder_mead;
pub mod peaks;
pub mod rng;
pub mod stats;

pub use realfft::num_complex::Complex64;

/// scipy.signal.hilbert: the analytic signal (its magnitude is the envelope).
pub fn hilbert(x: &[f64]) -> Vec<Complex64> {
    let n = x.len();
    let mut spectrum = fft::fft(x);
    let half = n / 2;
    for (k, v) in spectrum.iter_mut().enumerate() {
        let weight = if k == 0 || (n.is_multiple_of(2) && k == half) {
            1.0
        } else if k < n.div_ceil(2) {
            2.0
        } else {
            0.0
        };
        *v *= weight;
    }
    fft::fft_in_place(&mut spectrum, true);
    spectrum
}

/// |hilbert(x)|.
pub fn envelope(x: &[f64]) -> Vec<f64> {
    hilbert(x).iter().map(|c| c.norm()).collect()
}

/// scipy.signal.fftconvolve(a, b) in "full" mode.
pub fn fftconvolve(a: &[f64], b: &[f64]) -> Vec<f64> {
    if a.is_empty() || b.is_empty() {
        return vec![];
    }
    let len = a.len() + b.len() - 1;
    let n = fft::next_fast_len(len);
    let (fa, fb) = (fft::rfft(a, n), fft::rfft(b, n));
    let product: Vec<Complex64> = fa.iter().zip(&fb).map(|(x, y)| x * y).collect();
    let mut out = fft::irfft(&product, n);
    out.truncate(len);
    out
}
