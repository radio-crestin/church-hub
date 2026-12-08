//! Scales 4-byte pixels (BGRA or RGBA) down with a box filter: each output
//! pixel is the coverage-weighted average of the source pixels under it, so
//! text stays legible instead of aliasing. CPU-side, for the encoders that
//! take CPU pixels (Media Foundation on Windows, the JPEG fallback).

/// Taps of one output index along an axis: (first source index, weights in
/// 1/65536 summing to 65536).
fn axis_taps(source: usize, target: usize) -> Vec<(usize, Vec<u32>)> {
    let ratio = source as f64 / target as f64;
    (0..target)
        .map(|i| {
            let (start, end) = (i as f64 * ratio, (i as f64 + 1.0) * ratio);
            let first = start.floor() as usize;
            let last = (end.ceil() as usize).min(source);
            let mut weights: Vec<f64> = (first..last)
                .map(|s| (end.min(s as f64 + 1.0) - start.max(s as f64)).max(0.0))
                .collect();
            let total: f64 = weights.iter().sum();
            weights.iter_mut().for_each(|w| *w /= total);
            let mut fixed: Vec<u32> = weights
                .iter()
                .map(|w| (w * 65536.0).round() as u32)
                .collect();
            // Rounding drift goes to the largest weight: sums stay exact.
            let drift = 65536i64 - fixed.iter().map(|&w| w as i64).sum::<i64>();
            if let Some(max) = fixed.iter_mut().max() {
                *max = (*max as i64 + drift) as u32;
            }
            (first, fixed)
        })
        .collect()
}

/// `source` (`width`x`height`, rows `stride` bytes apart) scaled down to
/// `target_width`x`target_height`, tightly packed. Never scales up.
pub fn downscale(
    source: &[u8],
    width: usize,
    height: usize,
    stride: usize,
    target_width: usize,
    target_height: usize,
) -> Vec<u8> {
    let (tw, th) = (
        target_width.min(width).max(1),
        target_height.min(height).max(1),
    );
    if (tw, th) == (width, height) {
        return source
            .chunks(stride)
            .take(height)
            .flat_map(|row| &row[..width * 4])
            .copied()
            .collect();
    }
    // Horizontal pass into 16-bit intermediates (8.8 fixed point).
    let columns = axis_taps(width, tw);
    let mut wide = vec![0u16; tw * height * 4];
    for y in 0..height {
        let row = &source[y * stride..y * stride + width * 4];
        let out = &mut wide[y * tw * 4..(y + 1) * tw * 4];
        for (x, (first, weights)) in columns.iter().enumerate() {
            let mut sum = [0u32; 4];
            for (k, &w) in weights.iter().enumerate() {
                let px = &row[(first + k) * 4..(first + k) * 4 + 4];
                for c in 0..4 {
                    sum[c] += px[c] as u32 * w;
                }
            }
            for c in 0..4 {
                out[x * 4 + c] = (sum[c] >> 8) as u16;
            }
        }
    }
    // Vertical pass back to 8 bits.
    let rows = axis_taps(height, th);
    let mut out = vec![0u8; tw * th * 4];
    for (y, (first, weights)) in rows.iter().enumerate() {
        let dst = &mut out[y * tw * 4..(y + 1) * tw * 4];
        for (i, value) in dst.iter_mut().enumerate() {
            let mut sum = 0u64;
            for (k, &w) in weights.iter().enumerate() {
                sum += wide[(first + k) * tw * 4 + i] as u64 * w as u64;
            }
            *value = ((sum + (1 << 23)) >> 24).min(255) as u8;
        }
    }
    out
}

/// The largest even size within `max` keeping `size`'s aspect ratio (never
/// above `size`): 4:2:0 video needs even dimensions.
pub fn fit_even(size: (u32, u32), max: (u32, u32)) -> (u32, u32) {
    let scale = f64::min(
        1.0,
        f64::min(
            max.0 as f64 / size.0.max(1) as f64,
            max.1 as f64 / size.1.max(1) as f64,
        ),
    );
    let even = |v: f64| ((v.round() as u32) & !1).max(2);
    (even(size.0 as f64 * scale), even(size.1 as f64 * scale))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn halving_averages_each_two_by_two_block() {
        // 2x2 → 1x1: one pixel, the mean of four.
        let source = [
            0, 0, 0, 255, 100, 100, 100, 255, 200, 200, 200, 255, 100, 100, 100, 255,
        ];
        assert_eq!(downscale(&source, 2, 2, 8, 1, 1), vec![100, 100, 100, 255]);
    }

    #[test]
    fn a_flat_colour_stays_exact_at_any_ratio() {
        let source: Vec<u8> = [30u8, 140, 220, 255].repeat(7 * 5);
        let out = downscale(&source, 7, 5, 28, 3, 2);
        assert_eq!(out, [30u8, 140, 220, 255].repeat(6));
    }

    #[test]
    fn same_size_only_drops_row_padding() {
        let source = [1, 2, 3, 4, 9, 9, 5, 6, 7, 8, 9, 9];
        assert_eq!(downscale(&source, 1, 2, 6, 1, 1).len(), 4);
        assert_eq!(
            downscale(&source, 1, 2, 6, 5, 5),
            vec![1, 2, 3, 4, 5, 6, 7, 8]
        );
    }

    #[test]
    fn fit_even_keeps_the_ratio_and_even_sizes() {
        assert_eq!(fit_even((3840, 2160), (1920, 1080)), (1920, 1080));
        assert_eq!(fit_even((1601, 901), (4000, 4000)), (1600, 900));
        assert_eq!(fit_even((1000, 2160), (1920, 1080)), (500, 1080));
        assert_eq!(fit_even((1920, 1080), (640, 640)), (640, 360));
    }
}
