//! A frame as a GPU texture: on macOS the capture's IOSurface itself
//! (wrapped, never copied); otherwise one upload into a texture reused for
//! as long as the frame size stays the same.

use super::gpu_context::GpuContext;
use crate::screen_capture::frame::{Frame, PixelFormat, Pixels};

pub struct FrameTexture {
    pub texture: wgpu::Texture,
    pub size: (u32, u32),
    /// Uploaded into (CPU frames), so it can be reused for the next one.
    reusable: bool,
    format: wgpu::TextureFormat,
}

/// The texture showing `frame`, reusing `previous` when it can.
pub fn frame_texture(
    gpu: &GpuContext,
    frame: &Frame,
    previous: Option<FrameTexture>,
) -> Option<FrameTexture> {
    match &frame.pixels {
        Pixels::Cpu {
            data,
            stride,
            format,
        } => Some(upload(gpu, frame, data, *stride, *format, previous)),
        // Not on Metal (or the wrap failed): one upload instead.
        #[cfg(target_os = "macos")]
        Pixels::Surface(buffer) => macos::wrap_surface(gpu, buffer).or_else(|| {
            buffer.with_bytes(|data, stride| {
                Some(upload(
                    gpu,
                    frame,
                    data,
                    stride,
                    PixelFormat::Bgra,
                    previous,
                ))
            })
        }),
    }
}

fn upload(
    gpu: &GpuContext,
    frame: &Frame,
    data: &[u8],
    stride: usize,
    format: PixelFormat,
    previous: Option<FrameTexture>,
) -> FrameTexture {
    let size = (frame.width, frame.height);
    let format = match format {
        PixelFormat::Bgra => wgpu::TextureFormat::Bgra8UnormSrgb,
        PixelFormat::Rgba => wgpu::TextureFormat::Rgba8UnormSrgb,
    };
    let target = previous
        .filter(|t| t.reusable && t.size == size && t.format == format)
        .unwrap_or_else(|| FrameTexture {
            texture: gpu.device.create_texture(&wgpu::TextureDescriptor {
                label: Some("screen-share-frame"),
                size: extent(size),
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
                view_formats: &[],
            }),
            size,
            reusable: true,
            format,
        });
    gpu.queue.write_texture(
        wgpu::TexelCopyTextureInfo {
            texture: &target.texture,
            mip_level: 0,
            origin: wgpu::Origin3d::ZERO,
            aspect: wgpu::TextureAspect::All,
        },
        data,
        wgpu::TexelCopyBufferLayout {
            offset: 0,
            bytes_per_row: Some(stride as u32),
            rows_per_image: Some(frame.height),
        },
        extent(size),
    );
    target
}

pub fn extent((width, height): (u32, u32)) -> wgpu::Extent3d {
    wgpu::Extent3d {
        width,
        height,
        depth_or_array_layers: 1,
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use super::{extent, FrameTexture};
    use crate::screen_capture::capture::macos_buffer::PixelBuffer;
    use crate::screen_capture::gpu::gpu_context::GpuContext;
    use crate::screen_capture::log::{log, Level};
    use objc2_metal::{
        MTLDevice, MTLPixelFormat, MTLStorageMode, MTLTextureDescriptor, MTLTextureType,
        MTLTextureUsage,
    };
    use wgpu::hal::api::Metal;

    const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Bgra8UnormSrgb;

    /// Wraps the frame's IOSurface as a Metal texture (no copy); the pixel
    /// buffer lives until the GPU no longer uses the texture.
    pub fn wrap_surface(gpu: &GpuContext, buffer: &PixelBuffer) -> Option<FrameTexture> {
        let surface = buffer.io_surface()?;
        let size = buffer.size();
        let raw = unsafe {
            let device = gpu.device.as_hal::<Metal>()?;
            let descriptor =
                MTLTextureDescriptor::texture2DDescriptorWithPixelFormat_width_height_mipmapped(
                    MTLPixelFormat::BGRA8Unorm_sRGB,
                    size.0 as usize,
                    size.1 as usize,
                    false,
                );
            descriptor.setUsage(MTLTextureUsage::ShaderRead);
            descriptor.setStorageMode(MTLStorageMode::Shared);
            device
                .raw_device()
                .newTextureWithDescriptor_iosurface_plane(&descriptor, &surface, 0)
        };
        let Some(raw) = raw else {
            log(Level::Debug, "could not wrap the frame's IOSurface");
            return None;
        };
        let keep_alive = buffer.clone();
        let texture = unsafe {
            let hal = wgpu::hal::metal::Device::texture_from_raw(
                raw,
                FORMAT,
                MTLTextureType::Type2D,
                1,
                1,
                wgpu::hal::CopyExtent {
                    width: size.0,
                    height: size.1,
                    depth: 1,
                },
                Some(Box::new(move || drop(keep_alive))),
            );
            gpu.device.create_texture_from_hal::<Metal>(
                hal,
                &wgpu::TextureDescriptor {
                    label: Some("screen-share-surface"),
                    size: extent(size),
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: FORMAT,
                    usage: wgpu::TextureUsages::TEXTURE_BINDING,
                    view_formats: &[],
                },
                wgpu::TextureUses::RESOURCE,
            )
        };
        Some(FrameTexture {
            texture,
            size,
            reusable: false,
            format: FORMAT,
        })
    }
}
