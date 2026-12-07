//! One captured frame at the source's full resolution, as the capture
//! backend handed it over: CPU pixels, or (macOS) the IOSurface-backed pixel
//! buffer itself, which the GPU and the encoder read without a copy.

use std::time::Instant;

/// The byte order of CPU pixels.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PixelFormat {
    Bgra,
    Rgba,
}

pub enum Pixels {
    Cpu {
        data: Vec<u8>,
        stride: usize,
        format: PixelFormat,
    },
    #[cfg(target_os = "macos")]
    Surface(super::capture::macos_buffer::PixelBuffer),
}

pub struct Frame {
    pub seq: u64,
    pub width: u32,
    pub height: u32,
    /// When the backend received it: what latency is measured from.
    pub captured_at: Instant,
    pub pixels: Pixels,
}

impl Frame {
    /// Runs `read` on the frame's pixels in CPU memory (locking a GPU
    /// surface for reading if needed): data, bytes per row, format.
    pub fn with_cpu_pixels<T>(&self, read: impl FnOnce(&[u8], usize, PixelFormat) -> T) -> T {
        match &self.pixels {
            Pixels::Cpu {
                data,
                stride,
                format,
            } => read(data, *stride, *format),
            #[cfg(target_os = "macos")]
            Pixels::Surface(buffer) => {
                buffer.with_bytes(|data, stride| read(data, stride, PixelFormat::Bgra))
            }
        }
    }
}

/// Tightly packed RGBA rows from any frame (the JPEG fallback and tests).
pub fn to_rgba(frame: &Frame) -> Vec<u8> {
    let (w, h) = (frame.width as usize, frame.height as usize);
    frame.with_cpu_pixels(|data, stride, format| {
        let mut out = Vec::with_capacity(w * h * 4);
        for row in data.chunks(stride).take(h) {
            let row = &row[..w * 4];
            match format {
                PixelFormat::Rgba => out.extend_from_slice(row),
                PixelFormat::Bgra => {
                    for px in row.chunks_exact(4) {
                        out.extend_from_slice(&[px[2], px[1], px[0], px[3]]);
                    }
                }
            }
        }
        out
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn to_rgba_swaps_bgra_and_drops_row_padding() {
        // 2x1 BGRA with 4 bytes of padding per row.
        let frame = Frame {
            seq: 1,
            width: 2,
            height: 1,
            captured_at: Instant::now(),
            pixels: Pixels::Cpu {
                data: vec![1, 2, 3, 4, 5, 6, 7, 8, 0, 0, 0, 0],
                stride: 12,
                format: PixelFormat::Bgra,
            },
        };
        assert_eq!(to_rgba(&frame), vec![3, 2, 1, 4, 7, 6, 5, 8]);
    }
}
