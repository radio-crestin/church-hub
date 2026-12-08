//! H.264 with VideoToolbox, on the media engine: the captured IOSurface
//! goes in as is (VideoToolbox scales it and converts it to BT.709 YUV on
//! the GPU), low-latency rate control, no frame reordering.

use super::{EncodedFrame, EncoderSettings, VideoEncoder};
use crate::screen_capture::frame::{Frame, Pixels};
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::stream::avc::avcc_config;
use objc2::runtime::AnyObject;
use objc2_core_foundation::{CFDictionary, CFRetained, CFString, CFType};
use objc2_core_media::{
    kCMSampleAttachmentKey_NotSync, kCMVideoCodecType_H264, CMFormatDescription, CMSampleBuffer,
    CMTime, CMTimeFlags, CMVideoFormatDescriptionGetH264ParameterSetAtIndex,
};
use objc2_core_video::{
    kCVImageBufferColorPrimaries_ITU_R_709_2, kCVImageBufferTransferFunction_ITU_R_709_2,
    kCVImageBufferYCbCrMatrix_ITU_R_709_2, kCVPixelFormatType_32BGRA, kCVPixelFormatType_32RGBA,
    CVPixelBuffer, CVPixelBufferCreate, CVPixelBufferGetBaseAddress, CVPixelBufferGetBytesPerRow,
    CVPixelBufferLockBaseAddress, CVPixelBufferLockFlags, CVPixelBufferUnlockBaseAddress,
};
use objc2_foundation::{NSArray, NSDictionary, NSNumber, NSString};
use objc2_video_toolbox::{
    kVTCompressionPropertyKey_AllowFrameReordering, kVTCompressionPropertyKey_AverageBitRate,
    kVTCompressionPropertyKey_ColorPrimaries, kVTCompressionPropertyKey_ExpectedFrameRate,
    kVTCompressionPropertyKey_MaxKeyFrameInterval,
    kVTCompressionPropertyKey_PixelTransferProperties, kVTCompressionPropertyKey_ProfileLevel,
    kVTCompressionPropertyKey_RealTime, kVTCompressionPropertyKey_TransferFunction,
    kVTCompressionPropertyKey_YCbCrMatrix, kVTDownsamplingMode_Average,
    kVTEncodeFrameOptionKey_ForceKeyFrame, kVTPixelTransferPropertyKey_DownsamplingMode,
    VTCompressionSession, VTEncodeInfoFlags, VTSessionSetProperty,
};
use std::ffi::c_void;
use std::ptr::{null_mut, NonNull};
use std::sync::mpsc::{channel, Receiver, Sender};

type Output = Result<Option<EncodedFrame>, String>;

pub struct VtEncoder {
    session: CFRetained<VTCompressionSession>,
    output: Receiver<Output>,
    /// The callback's `Sender`, owned here and freed after the session.
    refcon: *mut Sender<Output>,
    settings: EncoderSettings,
    frame_index: i64,
}

// The session is used from one thread at a time (the stream's), and its
// callback only touches the channel.
unsafe impl Send for VtEncoder {}

impl VtEncoder {
    pub fn new(settings: EncoderSettings) -> Result<VtEncoder, String> {
        let (tx, output) = channel();
        let refcon = Box::into_raw(Box::new(tx));
        // Low-latency rate control (macOS 11.3+) emits each frame at once;
        // without it (older systems) the session still runs in real time.
        let session = create_session(settings, refcon, true)
            .or_else(|_| create_session(settings, refcon, false))
            .inspect_err(|_| drop(unsafe { Box::from_raw(refcon) }))?;
        let encoder = VtEncoder {
            session,
            output,
            refcon,
            settings,
            frame_index: 0,
        };
        encoder.configure();
        unsafe { encoder.session.prepare_to_encode_frames() };
        log(
            Level::Info,
            &format!(
                "H.264 (VideoToolbox) {}x{} at {} fps, {} kbit/s",
                settings.width,
                settings.height,
                settings.fps,
                settings.bitrate / 1000
            ),
        );
        Ok(encoder)
    }

    fn set(&self, key: &CFString, value: &AnyObject) {
        let status = unsafe { VTSessionSetProperty(&self.session, key, Some(cf(value))) };
        if status != 0 {
            log(
                Level::Debug,
                &format!("VideoToolbox property {key} not set: {status}"),
            );
        }
    }

    fn configure(&self) {
        let yes = NSNumber::new_bool(true);
        let no = NSNumber::new_bool(false);
        unsafe {
            self.set(kVTCompressionPropertyKey_RealTime, &yes);
            self.set(kVTCompressionPropertyKey_AllowFrameReordering, &no);
            self.set(
                kVTCompressionPropertyKey_ExpectedFrameRate,
                &NSNumber::new_u32(self.settings.fps),
            );
            // Keyframes come on demand (a viewer joins); this is the safety net.
            self.set(
                kVTCompressionPropertyKey_MaxKeyFrameInterval,
                &NSNumber::new_u32(self.settings.fps * 4),
            );
            self.set(
                kVTCompressionPropertyKey_ColorPrimaries,
                ns(kCVImageBufferColorPrimaries_ITU_R_709_2),
            );
            self.set(
                kVTCompressionPropertyKey_TransferFunction,
                ns(kCVImageBufferTransferFunction_ITU_R_709_2),
            );
            self.set(
                kVTCompressionPropertyKey_YCbCrMatrix,
                ns(kCVImageBufferYCbCrMatrix_ITU_R_709_2),
            );
            // Scaling down averages (sharp text), as the GPU surfaces do.
            let transfer = NSDictionary::from_slices(
                &[ns(kVTPixelTransferPropertyKey_DownsamplingMode)],
                &[ns(kVTDownsamplingMode_Average) as &AnyObject],
            );
            self.set(kVTCompressionPropertyKey_PixelTransferProperties, &transfer);
        }
        self.set_average_bitrate(self.settings.bitrate);
    }

    fn set_average_bitrate(&self, bits_per_second: u32) {
        self.set(
            unsafe { kVTCompressionPropertyKey_AverageBitRate },
            &NSNumber::new_u32(bits_per_second),
        );
    }

    /// The frame as a pixel buffer VideoToolbox reads: the captured one, or
    /// (polling fallback) a copy of the CPU pixels.
    fn pixel_buffer(frame: &Frame) -> Result<CFRetained<CVPixelBuffer>, String> {
        match &frame.pixels {
            Pixels::Surface(buffer) => {
                Ok(unsafe { CFRetained::retain(NonNull::from(buffer.raw())) })
            }
            Pixels::Cpu {
                data,
                stride,
                format,
            } => {
                let pixel_format = match format {
                    crate::screen_capture::frame::PixelFormat::Bgra => kCVPixelFormatType_32BGRA,
                    crate::screen_capture::frame::PixelFormat::Rgba => kCVPixelFormatType_32RGBA,
                };
                let mut out: *mut CVPixelBuffer = null_mut();
                let status = unsafe {
                    CVPixelBufferCreate(
                        None,
                        frame.width as usize,
                        frame.height as usize,
                        pixel_format,
                        None,
                        NonNull::from(&mut out),
                    )
                };
                let buffer = NonNull::new(out)
                    .filter(|_| status == 0)
                    .map(|b| unsafe { CFRetained::from_raw(b) })
                    .ok_or_else(|| format!("CVPixelBufferCreate failed: {status}"))?;
                unsafe {
                    CVPixelBufferLockBaseAddress(&buffer, CVPixelBufferLockFlags::empty());
                    let base = CVPixelBufferGetBaseAddress(&buffer) as *mut u8;
                    let dst_stride = CVPixelBufferGetBytesPerRow(&buffer);
                    let row = frame.width as usize * 4;
                    for y in 0..frame.height as usize {
                        std::ptr::copy_nonoverlapping(
                            data[y * stride..].as_ptr(),
                            base.add(y * dst_stride),
                            row,
                        );
                    }
                    CVPixelBufferUnlockBaseAddress(&buffer, CVPixelBufferLockFlags::empty());
                }
                Ok(buffer)
            }
        }
    }
}

impl VideoEncoder for VtEncoder {
    fn encode(&mut self, frame: &Frame, force_key: bool) -> Result<Option<EncodedFrame>, String> {
        let buffer = Self::pixel_buffer(frame)?;
        let time = CMTime {
            value: self.frame_index,
            timescale: self.settings.fps as i32,
            flags: CMTimeFlags::Valid,
            epoch: 0,
        };
        self.frame_index += 1;
        let options = force_key.then(|| {
            NSDictionary::from_slices(
                &[ns(unsafe { kVTEncodeFrameOptionKey_ForceKeyFrame })],
                &[&*NSNumber::new_bool(true) as &AnyObject],
            )
        });
        let options = options.as_deref().map(|d| unsafe {
            &*(d as *const NSDictionary<NSString, AnyObject>).cast::<CFDictionary>()
        });
        let invalid = CMTime {
            value: 0,
            timescale: 0,
            flags: CMTimeFlags::empty(),
            epoch: 0,
        };
        let status = unsafe {
            self.session
                .encode_frame(&buffer, time, invalid, options, null_mut(), null_mut())
        };
        if status != 0 {
            return Err(format!("VTCompressionSessionEncodeFrame failed: {status}"));
        }
        // Waits for this frame only (no reordering, nothing queued behind).
        unsafe { self.session.complete_frames(time) };
        self.output.try_recv().unwrap_or(Ok(None))
    }

    fn set_bitrate(&mut self, bits_per_second: u32) {
        self.set_average_bitrate(bits_per_second);
    }
}

impl Drop for VtEncoder {
    fn drop(&mut self) {
        unsafe {
            self.session.invalidate();
            drop(Box::from_raw(self.refcon));
        }
    }
}

fn create_session(
    settings: EncoderSettings,
    refcon: *mut Sender<Output>,
    low_latency: bool,
) -> Result<CFRetained<VTCompressionSession>, String> {
    // The keys newer than the oldest macOS the app runs on are spelled out
    // (their value is their name): a missing symbol would stop the app
    // from loading there.
    let spec = NSDictionary::from_slices(
        &[&*NSString::from_str("EnableLowLatencyRateControl")],
        &[&*NSNumber::new_bool(true) as &AnyObject],
    );
    let spec = low_latency.then(|| unsafe {
        &*(&*spec as *const NSDictionary<NSString, AnyObject>).cast::<CFDictionary>()
    });
    let mut session: *mut VTCompressionSession = null_mut();
    let status = unsafe {
        VTCompressionSession::create(
            None,
            settings.width as i32,
            settings.height as i32,
            kCMVideoCodecType_H264,
            spec,
            None,
            None,
            Some(on_encoded),
            refcon.cast(),
            NonNull::from(&mut session),
        )
    };
    let session = NonNull::new(session)
        .filter(|_| status == 0)
        .map(|s| unsafe { CFRetained::from_raw(s) })
        .ok_or_else(|| format!("VTCompressionSessionCreate failed: {status}"))?;
    let profile = NSString::from_str(if low_latency {
        "H264_ConstrainedHigh_AutoLevel"
    } else {
        "H264_High_AutoLevel"
    });
    let status = unsafe {
        VTSessionSetProperty(
            &session,
            kVTCompressionPropertyKey_ProfileLevel,
            Some(cf(&profile)),
        )
    };
    if status != 0 {
        log(Level::Debug, &format!("H.264 profile not set: {status}"));
    }
    Ok(session)
}

unsafe extern "C-unwind" fn on_encoded(
    refcon: *mut c_void,
    _frame_refcon: *mut c_void,
    status: i32,
    _flags: VTEncodeInfoFlags,
    sample: *mut CMSampleBuffer,
) {
    let tx = unsafe { &*(refcon as *const Sender<Output>) };
    let result = if status != 0 {
        Err(format!("VideoToolbox encode failed: {status}"))
    } else {
        Ok(unsafe { sample.as_ref() }.and_then(encoded_frame))
    };
    let _ = tx.send(result);
}

fn encoded_frame(sample: &CMSampleBuffer) -> Option<EncodedFrame> {
    let block = unsafe { sample.data_buffer() }?;
    let length = unsafe { block.data_length() };
    let mut data = vec![0u8; length];
    let status =
        unsafe { block.copy_data_bytes(0, length, NonNull::new(data.as_mut_ptr().cast())?) };
    if status != 0 {
        return None;
    }
    let key = !not_sync(sample);
    let config = if key {
        unsafe { sample.format_description() }.and_then(|f| parameter_sets(&f))
    } else {
        None
    };
    Some(EncodedFrame { data, key, config })
}

/// kCMSampleAttachmentKey_NotSync: set on every frame but keyframes.
fn not_sync(sample: &CMSampleBuffer) -> bool {
    let Some(array) = (unsafe { sample.sample_attachments_array(false) }) else {
        return false;
    };
    let array: &NSArray<NSDictionary<NSString, AnyObject>> =
        unsafe { &*(&*array as *const objc2_core_foundation::CFArray).cast() };
    array.firstObject().is_some_and(|attachments| {
        attachments
            .objectForKey(ns(unsafe { kCMSampleAttachmentKey_NotSync }))
            .and_then(|v| v.downcast::<NSNumber>().ok())
            .is_some_and(|v| v.boolValue())
    })
}

/// The avcC record from the format description's SPS and PPS.
fn parameter_sets(format: &CMFormatDescription) -> Option<Vec<u8>> {
    let set = |index: usize| -> Option<Vec<u8>> {
        let (mut pointer, mut size) = (std::ptr::null(), 0usize);
        let status = unsafe {
            CMVideoFormatDescriptionGetH264ParameterSetAtIndex(
                format,
                index,
                &mut pointer,
                &mut size,
                null_mut(),
                null_mut(),
            )
        };
        (status == 0 && !pointer.is_null())
            .then(|| unsafe { std::slice::from_raw_parts(pointer, size) }.to_vec())
    };
    Some(avcc_config(&set(0)?, &set(1)?))
}

/// A CoreFoundation string as its toll-free bridged Foundation object.
fn ns(string: &CFString) -> &NSString {
    unsafe { &*(string as *const CFString).cast() }
}

/// A Foundation object as its toll-free bridged CoreFoundation type.
fn cf(object: &AnyObject) -> &CFType {
    unsafe { &*(object as *const AnyObject).cast() }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::screen_capture::frame::PixelFormat;
    use std::time::Instant;

    fn frame(seq: u64) -> Frame {
        Frame {
            seq,
            width: 1280,
            height: 720,
            captured_at: Instant::now(),
            pixels: Pixels::Cpu {
                data: [40u8, 200, 90, 255].repeat(1280 * 720),
                stride: 1280 * 4,
                format: PixelFormat::Bgra,
            },
        }
    }

    #[test]
    fn encodes_scaled_frames_with_keyframes_on_demand() {
        let settings = EncoderSettings {
            width: 640,
            height: 360,
            fps: 30,
            bitrate: 2_000_000,
        };
        let mut encoder = VtEncoder::new(settings).unwrap();
        let first = encoder.encode(&frame(1), true).unwrap().expect("a frame");
        assert!(first.key);
        let config = first.config.expect("avcC with the keyframe");
        assert_eq!(config[0], 1, "avcC version");
        let length = u32::from_be_bytes(first.data[..4].try_into().unwrap()) as usize;
        assert!(length > 0 && length + 4 <= first.data.len(), "AVCC framing");

        let second = encoder.encode(&frame(2), false).unwrap().expect("a frame");
        assert!(!second.key && second.config.is_none());
        let forced = encoder.encode(&frame(3), true).unwrap().expect("a frame");
        assert!(forced.key);
    }
}
