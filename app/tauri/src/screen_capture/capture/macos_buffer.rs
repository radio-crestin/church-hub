//! A ScreenCaptureKit frame: the IOSurface-backed CVPixelBuffer (BGRA, sRGB)
//! kept alive for as long as the GPU or the encoder reads it.

use objc2_core_foundation::CFRetained;
use objc2_core_video::{
    CVPixelBuffer, CVPixelBufferGetBaseAddress, CVPixelBufferGetBytesPerRow,
    CVPixelBufferGetHeight, CVPixelBufferGetIOSurface, CVPixelBufferGetWidth,
    CVPixelBufferLockBaseAddress, CVPixelBufferLockFlags, CVPixelBufferUnlockBaseAddress,
};
use objc2_io_surface::IOSurfaceRef;

#[derive(Clone)]
pub struct PixelBuffer(CFRetained<CVPixelBuffer>);

// CoreVideo buffers are reference counted atomically and only ever read
// here (read-only locks), so they may cross threads.
unsafe impl Send for PixelBuffer {}
unsafe impl Sync for PixelBuffer {}

impl PixelBuffer {
    pub fn new(buffer: CFRetained<CVPixelBuffer>) -> PixelBuffer {
        PixelBuffer(buffer)
    }

    pub fn raw(&self) -> &CVPixelBuffer {
        &self.0
    }

    pub fn size(&self) -> (u32, u32) {
        (
            CVPixelBufferGetWidth(&self.0) as u32,
            CVPixelBufferGetHeight(&self.0) as u32,
        )
    }

    pub fn io_surface(&self) -> Option<CFRetained<IOSurfaceRef>> {
        CVPixelBufferGetIOSurface(Some(&self.0))
    }

    /// Runs `read` with the pixels mapped for reading: bytes and row stride.
    pub fn with_bytes<T>(&self, read: impl FnOnce(&[u8], usize) -> T) -> T {
        let flags = CVPixelBufferLockFlags::ReadOnly;
        unsafe { CVPixelBufferLockBaseAddress(&self.0, flags) };
        let stride = CVPixelBufferGetBytesPerRow(&self.0);
        let height = CVPixelBufferGetHeight(&self.0);
        let base = CVPixelBufferGetBaseAddress(&self.0) as *const u8;
        let bytes: &[u8] = if base.is_null() {
            &[]
        } else {
            unsafe { std::slice::from_raw_parts(base, stride * height) }
        };
        let result = read(bytes, stride);
        unsafe { CVPixelBufferUnlockBaseAddress(&self.0, flags) };
        result
    }
}
