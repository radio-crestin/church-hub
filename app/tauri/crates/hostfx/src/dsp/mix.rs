//! Energy-preserving mixing matrices for multichannel reverbs (Jot's FDNs; Signalsmith's "Let's
//! write a reverb", 2021): every channel feeds every other, and the total energy stays the same.

/// In-place Hadamard transform, scaled to keep the energy (`N` a power of two).
#[inline]
pub fn hadamard<const N: usize>(x: &mut [f32; N]) {
    let mut half = 1;
    while half < N {
        let mut start = 0;
        while start < N {
            for i in start..start + half {
                let (a, b) = (x[i], x[i + half]);
                x[i] = a + b;
                x[i + half] = a - b;
            }
            start += 2 * half;
        }
        half *= 2;
    }
    let scale = 1.0 / (N as f32).sqrt();
    for v in x.iter_mut() {
        *v *= scale;
    }
}

/// In-place Householder reflection `I - 2/N·11ᵀ`: cheap (one sum) and fully diffusing.
#[inline]
pub fn householder<const N: usize>(x: &mut [f32; N]) {
    let factor = -2.0 / N as f32 * x.iter().sum::<f32>();
    for v in x.iter_mut() {
        *v += factor;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn energy(x: &[f32]) -> f32 {
        x.iter().map(|v| v * v).sum()
    }

    #[test]
    fn both_keep_the_energy_and_spread_one_channel_over_all() {
        let mut x = [1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0];
        hadamard(&mut x);
        assert!((energy(&x) - 1.0).abs() < 1e-6);
        assert!(x.iter().all(|v| v.abs() > 0.3));
        let mut y = [0.3, -0.2, 0.9, 0.1, 0.0, 0.4, -0.7, 0.2];
        let before = energy(&y);
        householder(&mut y);
        assert!((energy(&y) - before).abs() < 1e-5);
    }
}
