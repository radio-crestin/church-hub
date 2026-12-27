//! Reads the PipeWire stream of a shared screen or window into the hub, until
//! it is told to quit.

use crate::screen_capture::frame::{PixelFormat, Pixels};
use crate::screen_capture::frame_hub::FrameHub;
use pipewire::buffer::Buffer;
use pipewire::channel::Receiver;
use pipewire::context::ContextRc;
use pipewire::keys::{MEDIA_CATEGORY, MEDIA_ROLE, MEDIA_TYPE};
use pipewire::main_loop::MainLoopRc;
use pipewire::spa::buffer::meta::MetaVideoCrop;
use pipewire::spa::param::format::{FormatProperties, MediaSubtype, MediaType};
use pipewire::spa::param::video::{VideoFormat, VideoInfoRaw};
use pipewire::spa::param::ParamType;
use pipewire::spa::pod::{self, serialize::PodSerializer, Pod};
use pipewire::spa::utils::{Direction, Fraction, Rectangle, SpaTypes};
use pipewire::stream::{StreamFlags, StreamRc};
use std::io::Cursor;
use std::os::fd::OwnedFd;
use std::sync::Arc;
use std::time::Instant;

pub fn record(
    node: u32,
    remote: OwnedFd,
    fps: u32,
    hub: &Arc<FrameHub>,
    quitting: Receiver<()>,
) -> Result<(), pipewire::Error> {
    pipewire::init();
    let main_loop = MainLoopRc::new(None)?;
    let core = ContextRc::new(&main_loop, None)?.connect_fd_rc(remote, None)?;
    let stream = StreamRc::new(
        core,
        "church-hub",
        pipewire::properties::properties! {
            *MEDIA_TYPE => "Video",
            *MEDIA_CATEGORY => "Capture",
            *MEDIA_ROLE => "Screen",
        },
    )?;
    let hub = hub.clone();
    let _listener = stream
        .add_local_listener_with_user_data(VideoInfoRaw::default())
        .param_changed(|stream, info, id, param| {
            let Some(param) = param.filter(|_| id == ParamType::Format.as_raw()) else {
                return;
            };
            if info.parse(param).is_ok() {
                let crop = bytes_of(crop_wanted());
                let _ = stream.update_params(&mut [pod_in(&crop)]);
            }
        })
        .process(move |stream, info| {
            // Only the newest picture counts; the others go straight back.
            let mut newest = None;
            while let Some(buffer) = stream.dequeue_buffer() {
                newest = Some(buffer);
            }
            if let Some((width, height, pixels)) = newest.and_then(|b| picture(b, info)) {
                hub.publish(width, height, Instant::now(), pixels);
            }
        })
        .register()?;
    let formats = bytes_of(formats_read(fps));
    stream.connect(
        Direction::Input,
        Some(node),
        StreamFlags::AUTOCONNECT | StreamFlags::MAP_BUFFERS,
        &mut [pod_in(&formats)],
    )?;
    let looping = main_loop.clone();
    let _quitting = quitting.attach(main_loop.loop_(), move |()| looping.quit());
    main_loop.run();
    Ok(())
}

/// The buffer's picture; None when only the pointer's shape or place changed.
fn picture(mut buffer: Buffer, info: &VideoInfoRaw) -> Option<(u32, u32, Pixels)> {
    let format = match info.format() {
        VideoFormat::BGRx | VideoFormat::BGRA => PixelFormat::Bgra,
        _ => PixelFormat::Rgba,
    };
    let full = (info.size().width, info.size().height);
    // A shared window lies in a picture as large as its screen.
    let (x, y, width, height) = buffer
        .find_meta::<MetaVideoCrop>()
        .map(MetaVideoCrop::meta_region)
        .filter(|region| region.is_valid())
        .map(|r| {
            (
                r.position().x,
                r.position().y,
                r.size().width,
                r.size().height,
            )
        })
        .unwrap_or((0, 0, full.0, full.1));
    let data = buffer.datas_mut().first_mut()?;
    let (offset, size, stride) = {
        let chunk = data.chunk();
        (
            chunk.offset() as usize,
            chunk.size() as usize,
            usize::try_from(chunk.stride()).ok()?,
        )
    };
    if size == 0 {
        return None;
    }
    let bytes = data.data()?.get(offset..)?;
    crop(bytes, stride, (x, y, width, height), full).map(|data| {
        let pixels = Pixels::Cpu {
            data,
            stride: width as usize * 4,
            format,
        };
        (width, height, pixels)
    })
}

/// The rows of `area` alone; None when it isn't all inside the picture.
fn crop(
    bytes: &[u8],
    stride: usize,
    (x, y, width, height): (i32, i32, u32, u32),
    full: (u32, u32),
) -> Option<Vec<u8>> {
    let (x, y) = (u32::try_from(x).ok()?, u32::try_from(y).ok()?);
    if x.checked_add(width)? > full.0 || y.checked_add(height)? > full.1 {
        return None;
    }
    let row = width as usize * 4;
    let mut cropped = Vec::with_capacity(row * height as usize);
    for line in y..y + height {
        let from = line as usize * stride + x as usize * 4;
        cropped.extend_from_slice(bytes.get(from..from + row)?);
    }
    Some(cropped)
}

fn formats_read(fps: u32) -> pod::Object {
    let any = Rectangle {
        width: 1,
        height: 1,
    };
    let largest = Rectangle {
        width: 16384,
        height: 16384,
    };
    let rate = |num| Fraction { num, denom: 1 };
    pod::object!(
        SpaTypes::ObjectParamFormat,
        ParamType::EnumFormat,
        pod::property!(FormatProperties::MediaType, Id, MediaType::Video),
        pod::property!(FormatProperties::MediaSubtype, Id, MediaSubtype::Raw),
        pod::property!(
            FormatProperties::VideoFormat,
            Choice,
            Enum,
            Id,
            VideoFormat::BGRx,
            VideoFormat::BGRx,
            VideoFormat::BGRA,
            VideoFormat::RGBx,
            VideoFormat::RGBA,
        ),
        pod::property!(
            FormatProperties::VideoSize,
            Choice,
            Range,
            Rectangle,
            any,
            any,
            largest
        ),
        // 0: as often as the picture changes.
        pod::property!(
            FormatProperties::VideoFramerate,
            Choice,
            Range,
            Fraction,
            rate(0),
            rate(0),
            rate(fps)
        ),
    )
}

/// Asks for the shared window's place in the picture with every buffer.
fn crop_wanted() -> pod::Object {
    use pipewire::spa::sys;
    pod::Object {
        type_: SpaTypes::ObjectParamMeta.as_raw(),
        id: ParamType::Meta.as_raw(),
        properties: vec![
            pod::Property::new(
                sys::SPA_PARAM_META_type,
                pod::Value::Id(pipewire::spa::utils::Id(sys::SPA_META_VideoCrop)),
            ),
            pod::Property::new(
                sys::SPA_PARAM_META_size,
                pod::Value::Int(std::mem::size_of::<sys::spa_meta_region>() as i32),
            ),
        ],
    }
}

fn bytes_of(object: pod::Object) -> Vec<u8> {
    PodSerializer::serialize(Cursor::new(Vec::new()), &pod::Value::Object(object))
        .expect("a well-formed pod")
        .0
        .into_inner()
}

fn pod_in(bytes: &[u8]) -> &Pod {
    Pod::from_bytes(bytes).expect("a well-formed pod")
}

#[cfg(test)]
mod tests {
    use super::*;

    /// 3 x 2 pixels, each four times its own number, in rows of 16 bytes.
    fn picture_of_six() -> Vec<u8> {
        let mut bytes = Vec::new();
        for row in [[1u8, 2, 3, 0], [4, 5, 6, 0]] {
            for pixel in row {
                bytes.extend_from_slice(&[pixel; 4]);
            }
        }
        bytes
    }

    #[test]
    fn a_shared_window_is_cut_out_of_its_screen() {
        let bytes = picture_of_six();
        let cut = crop(&bytes, 16, (1, 0, 2, 2), (3, 2)).unwrap();
        let pixels: Vec<u8> = cut.chunks(4).map(|p| p[0]).collect();
        assert_eq!(pixels, [2, 3, 5, 6]);
    }

    #[test]
    fn an_area_past_the_edge_gives_no_picture() {
        let bytes = picture_of_six();
        for area in [(2, 0, 2, 2), (0, 1, 3, 2), (-1, 0, 2, 2)] {
            assert_eq!(crop(&bytes, 16, area, (3, 2)), None, "{area:?}");
        }
        assert_eq!(crop(&bytes[..16], 16, (0, 0, 3, 2), (3, 2)), None);
    }
}
