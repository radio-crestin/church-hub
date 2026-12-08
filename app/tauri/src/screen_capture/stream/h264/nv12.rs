//! BGRA/RGBA to NV12 (a Y plane, then interleaved U/V at half size), BT.709
//! limited range: what Media Foundation's H.264 encoders take, matching the
//! BT.709 tags in the stream.

use crate::screen_capture::frame::PixelFormat;

/// BT.709 limited range in 8-bit fixed point (×256).
fn luma(r: i32, g: i32, b: i32) -> u8 {
    (16 + ((47 * r + 157 * g + 16 * b + 128) >> 8)) as u8
}

fn chroma(r: i32, g: i32, b: i32) -> (u8, u8) {
    let u = 128 + ((-26 * r - 86 * g + 112 * b + 128) >> 8);
    let v = 128 + ((112 * r - 102 * g - 10 * b + 128) >> 8);
    (u.clamp(0, 255) as u8, v.clamp(0, 255) as u8)
}

/// `pixels` is `width`×`height` (both even), 4 bytes a pixel, rows packed.
pub fn to_nv12(pixels: &[u8], width: usize, height: usize, format: PixelFormat) -> Vec<u8> {
    let (ri, bi) = match format {
        PixelFormat::Bgra => (2, 0),
        PixelFormat::Rgba => (0, 2),
    };
    let rgb = |x: usize, y: usize| {
        let p = &pixels[(y * width + x) * 4..];
        (p[ri] as i32, p[1] as i32, p[bi] as i32)
    };
    let mut out = vec![0u8; width * height * 3 / 2];
    let (luma_plane, uv_plane) = out.split_at_mut(width * height);
    for y in (0..height).step_by(2) {
        for x in (0..width).step_by(2) {
            let mut sum = (0, 0, 0);
            for (dx, dy) in [(0, 0), (1, 0), (0, 1), (1, 1)] {
                let (r, g, b) = rgb(x + dx, y + dy);
                luma_plane[(y + dy) * width + x + dx] = luma(r, g, b);
                sum = (sum.0 + r, sum.1 + g, sum.2 + b);
            }
            let (u, v) = chroma((sum.0 + 2) / 4, (sum.1 + 2) / 4, (sum.2 + 2) / 4);
            let at = (y / 2) * width + x;
            uv_plane[at] = u;
            uv_plane[at + 1] = v;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn solid(bgra: [u8; 4]) -> Vec<u8> {
        to_nv12(&bgra.repeat(4 * 2), 4, 2, PixelFormat::Bgra)
    }

    #[test]
    fn white_black_and_red_take_their_bt709_limited_range_values() {
        let white = solid([255, 255, 255, 255]);
        assert_eq!((white[0], white[8], white[9]), (235, 128, 128));
        let black = solid([0, 0, 0, 255]);
        assert_eq!((black[0], black[8], black[9]), (16, 128, 128));
        let red = solid([0, 0, 255, 255]);
        assert_eq!((red[0], red[8], red[9]), (63, 102, 240));
    }

    #[test]
    fn rgba_and_bgra_agree_and_the_layout_is_nv12() {
        let bgra = to_nv12(&[10, 20, 200, 255].repeat(8), 4, 2, PixelFormat::Bgra);
        let rgba = to_nv12(&[200, 20, 10, 255].repeat(8), 4, 2, PixelFormat::Rgba);
        assert_eq!(bgra, rgba);
        // 8 luma bytes, then one U/V pair per 2×2 block.
        assert_eq!(bgra.len(), 8 + 4);
    }
}
