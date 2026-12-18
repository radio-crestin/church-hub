//! numpy.fft's rfft/irfft/rfftfreq and a complex FFT, on realfft/rustfft with cached plans.

use super::Complex64;
use realfft::RealFftPlanner;
use rustfft::FftPlanner;
use std::cell::RefCell;

thread_local! {
    static REAL_PLANNER: RefCell<RealFftPlanner<f64>> = RefCell::new(RealFftPlanner::new());
    static COMPLEX_PLANNER: RefCell<FftPlanner<f64>> = RefCell::new(FftPlanner::new());
}

/// np.fft.rfft(x, n): x cropped or zero-padded to n samples, n / 2 + 1 bins.
pub fn rfft(x: &[f64], n: usize) -> Vec<Complex64> {
    let mut input = vec![0.0; n];
    let used = x.len().min(n);
    input[..used].copy_from_slice(&x[..used]);
    let plan = REAL_PLANNER.with(|p| p.borrow_mut().plan_fft_forward(n));
    let mut output = plan.make_output_vec();
    plan.process(&mut input, &mut output).expect("rfft sizes");
    output
}

/// np.fft.irfft(spectrum, n): the imaginary parts of the DC and Nyquist bins are ignored, like numpy.
pub fn irfft(spectrum: &[Complex64], n: usize) -> Vec<f64> {
    let bins = n / 2 + 1;
    let mut input = vec![Complex64::new(0.0, 0.0); bins];
    let used = spectrum.len().min(bins);
    input[..used].copy_from_slice(&spectrum[..used]);
    input[0].im = 0.0;
    if n.is_multiple_of(2) {
        input[bins - 1].im = 0.0;
    }
    let plan = REAL_PLANNER.with(|p| p.borrow_mut().plan_fft_inverse(n));
    let mut output = plan.make_output_vec();
    plan.process(&mut input, &mut output).expect("irfft sizes");
    let scale = 1.0 / n as f64;
    output.iter_mut().for_each(|v| *v *= scale);
    output
}

/// np.fft.rfftfreq(n, d).
pub fn rfftfreq(n: usize, d: f64) -> Vec<f64> {
    (0..=n / 2).map(|k| k as f64 / (n as f64 * d)).collect()
}

/// In-place complex FFT (forward, or inverse scaled by 1/n like numpy's ifft).
pub fn fft_in_place(data: &mut [Complex64], inverse: bool) {
    let n = data.len();
    if n == 0 {
        return;
    }
    let plan = COMPLEX_PLANNER.with(|p| {
        let mut planner = p.borrow_mut();
        if inverse { planner.plan_fft_inverse(n) } else { planner.plan_fft_forward(n) }
    });
    plan.process(data);
    if inverse {
        let scale = 1.0 / n as f64;
        data.iter_mut().for_each(|v| *v *= scale);
    }
}

/// np.fft.fft of a real signal (full spectrum).
pub fn fft(x: &[f64]) -> Vec<Complex64> {
    let mut data: Vec<Complex64> = x.iter().map(|&v| Complex64::new(v, 0.0)).collect();
    fft_in_place(&mut data, false);
    data
}

/// 1 << ceil(log2(n)): the FFT size numpy code here builds with `1 << int(np.ceil(np.log2(n)))`.
pub fn next_pow2(n: f64) -> usize {
    1usize << (n.log2().ceil().max(0.0) as u32)
}

/// Smallest 2-3-5-smooth length >= n (scipy.fft.next_fast_len for real transforms).
pub fn next_fast_len(n: usize) -> usize {
    if n <= 6 {
        return n.max(1);
    }
    let mut best = n.next_power_of_two();
    let mut p5 = 1;
    while p5 < best {
        let mut p35 = p5;
        while p35 < best {
            // Smallest power of two that brings p35 up to n.
            let mut candidate = p35;
            while candidate < n {
                candidate *= 2;
            }
            best = best.min(candidate);
            p35 *= 3;
        }
        p5 *= 5;
    }
    best
}
