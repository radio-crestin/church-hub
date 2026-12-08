//! H.264 on Windows with Media Foundation: the GPU's encoder (a hardware
//! MFT) when there is one, else Microsoft's software H.264 encoder. Both
//! ship with Windows, which holds their H.264 licence.
//!
//! Low latency, no B-frames, constant bitrate that can change while
//! streaming, keyframes on demand, BT.709 limited range. The frame is
//! box-scaled and converted to NV12 on the CPU first (one copy, as the
//! Windows capture already maps its frame to the CPU).
//!
//! Hardware MFTs are asynchronous: they ask for input and announce output
//! with events. The software MFT is synchronous. A hardware encoder that
//! fails once is not tried again in this run; the software one takes over.

use super::nv12::to_nv12;
use super::{EncodedFrame, EncoderSettings, VideoEncoder};
use crate::screen_capture::frame::Frame;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::stream::avc::{annexb_to_avcc, avcc_config};
use crate::screen_capture::stream::scale::downscale;
use std::collections::VecDeque;
use std::mem::ManuallyDrop;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};
use windows::core::{IUnknown, Interface, GUID};
use windows::Win32::Media::MediaFoundation::*;
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED,
};
use windows::Win32::System::Variant::VARIANT;

/// How long an asynchronous (hardware) encoder may take to ask for a frame
/// (else it counts as failed) or to hand one back.
const ASYNC_WAIT: Duration = Duration::from_millis(500);
const HNS_PER_SECOND: i64 = 10_000_000;

/// Set once a hardware encoder failed: the software one is used from then on.
static HARDWARE_FAILED: AtomicBool = AtomicBool::new(false);

fn mf<T>(what: &str, result: windows::core::Result<T>) -> Result<T, String> {
    result.map_err(|e| format!("{what}: {e}"))
}

pub struct MfEncoder {
    transform: IMFTransform,
    codec: ICodecAPI,
    /// Set for asynchronous (hardware) encoders.
    events: Option<IMFMediaEventGenerator>,
    /// The hardware encoder's activation object, shut down on drop.
    activate: Option<IMFActivate>,
    settings: EncoderSettings,
    output_size: u32,
    provides_samples: bool,
    /// Input requests an asynchronous encoder made that no frame answered yet.
    inputs_wanted: u32,
    /// Outputs an asynchronous encoder finished, oldest first.
    ready: VecDeque<Vec<u8>>,
    frames: i64,
    config: Option<Vec<u8>>,
}

// The encoder lives on the stream thread that made it (a COM MTA thread).
unsafe impl Send for MfEncoder {}

impl MfEncoder {
    pub fn new(settings: EncoderSettings) -> Result<MfEncoder, String> {
        unsafe {
            // S_FALSE (already initialised) is fine; MTA is what MF wants.
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            mf("MFStartup", MFStartup(MF_VERSION, MFSTARTUP_LITE))?;
        }
        if !HARDWARE_FAILED.load(Ordering::Relaxed) {
            for activate in hardware_encoders() {
                let name = friendly_name(&activate);
                let made = unsafe { activate.ActivateObject::<IMFTransform>() }
                    .map_err(|e| e.to_string())
                    .and_then(|t| MfEncoder::configure(t, Some(activate.clone()), settings));
                match made {
                    Ok(encoder) => {
                        log_started(&name, settings);
                        return Ok(encoder);
                    }
                    Err(e) => {
                        log(Level::Debug, &format!("H.264 encoder {name} refused: {e}"));
                        let _ = unsafe { activate.ShutdownObject() };
                    }
                }
            }
        }
        let transform: IMFTransform = mf("the software H.264 encoder", unsafe {
            CoCreateInstance(
                &CLSID_MSH264EncoderMFT,
                None::<&IUnknown>,
                CLSCTX_INPROC_SERVER,
            )
        })?;
        let encoder = MfEncoder::configure(transform, None, settings)?;
        log_started("Microsoft (software)", settings);
        Ok(encoder)
    }

    fn configure(
        transform: IMFTransform,
        activate: Option<IMFActivate>,
        settings: EncoderSettings,
    ) -> Result<MfEncoder, String> {
        unsafe {
            let events = match transform.GetAttributes() {
                Ok(attributes) => {
                    let _ = attributes.SetUINT32(&MF_LOW_LATENCY, 1);
                    if attributes.GetUINT32(&MF_TRANSFORM_ASYNC).unwrap_or(0) == 1 {
                        mf(
                            "unlock the async encoder",
                            attributes.SetUINT32(&MF_TRANSFORM_ASYNC_UNLOCK, 1),
                        )?;
                        Some(mf(
                            "its events",
                            transform.cast::<IMFMediaEventGenerator>(),
                        )?)
                    } else {
                        None
                    }
                }
                Err(_) => None,
            };
            let codec = mf("ICodecAPI", transform.cast::<ICodecAPI>())?;
            // Rate control is set before the output type, which fixes it.
            set_value(
                &codec,
                &CODECAPI_AVEncCommonRateControlMode,
                VARIANT::from(eAVEncCommonRateControlMode_CBR.0 as u32),
            )?;
            set_value(
                &codec,
                &CODECAPI_AVEncCommonMeanBitRate,
                VARIANT::from(settings.bitrate),
            )?;
            set_value(&codec, &CODECAPI_AVLowLatencyMode, VARIANT::from(true))?;
            // Optional: not every encoder takes them, and their defaults are
            // close (no B-frames in low-latency mode).
            let _ = set_value(
                &codec,
                &CODECAPI_AVEncMPVDefaultBPictureCount,
                VARIANT::from(0u32),
            );
            let _ = set_value(
                &codec,
                &CODECAPI_AVEncMPVGOPSize,
                VARIANT::from(settings.fps * 4),
            );

            let output = mf("output type", media_type(&MFVideoFormat_H264, settings))?;
            mf(
                "bitrate",
                output.SetUINT32(&MF_MT_AVG_BITRATE, settings.bitrate),
            )?;
            mf(
                "profile",
                output.SetUINT32(&MF_MT_MPEG2_PROFILE, eAVEncH264VProfile_High.0 as u32),
            )?;
            mf(
                "set the output type",
                transform.SetOutputType(0, &output, 0),
            )?;
            let input = mf("input type", media_type(&MFVideoFormat_NV12, settings))?;
            mf("set the input type", transform.SetInputType(0, &input, 0))?;

            let info = mf("output stream info", transform.GetOutputStreamInfo(0))?;
            let provides = (MFT_OUTPUT_STREAM_PROVIDES_SAMPLES.0
                | MFT_OUTPUT_STREAM_CAN_PROVIDE_SAMPLES.0) as u32;
            let output_size = info.cbSize.max(settings.width * settings.height * 3 / 2);

            for message in [
                MFT_MESSAGE_NOTIFY_BEGIN_STREAMING,
                MFT_MESSAGE_NOTIFY_START_OF_STREAM,
            ] {
                mf("start streaming", transform.ProcessMessage(message, 0))?;
            }
            Ok(MfEncoder {
                transform,
                codec,
                events,
                activate,
                settings,
                output_size,
                provides_samples: info.dwFlags & provides != 0,
                inputs_wanted: 0,
                ready: VecDeque::new(),
                frames: 0,
                config: None,
            })
        }
    }

    /// The frame as an NV12 sample at the encoder's size.
    fn input_sample(&mut self, frame: &Frame) -> Result<IMFSample, String> {
        let (w, h) = (self.settings.width as usize, self.settings.height as usize);
        let nv12 = frame.with_cpu_pixels(|data, stride, format| {
            let (fw, fh) = (frame.width as usize, frame.height as usize);
            // The settings come from this frame's size, so it is never smaller.
            (fw >= w && fh >= h)
                .then(|| to_nv12(&downscale(data, fw, fh, stride, w, h), w, h, format))
        });
        let nv12 = nv12.ok_or("the frame is smaller than the encoder")?;
        unsafe {
            let buffer = mf("input buffer", MFCreateMemoryBuffer(nv12.len() as u32))?;
            write_buffer(&buffer, &nv12)?;
            let sample = mf("input sample", MFCreateSample())?;
            mf("add buffer", sample.AddBuffer(&buffer))?;
            let fps = self.settings.fps.max(1) as i64;
            mf(
                "time",
                sample.SetSampleTime(self.frames * HNS_PER_SECOND / fps),
            )?;
            mf("duration", sample.SetSampleDuration(HNS_PER_SECOND / fps))?;
            self.frames += 1;
            Ok(sample)
        }
    }

    /// The next event of an asynchronous encoder, waiting up to `wait`.
    fn next_event(
        events: &IMFMediaEventGenerator,
        wait: Duration,
    ) -> Result<Option<MF_EVENT_TYPE>, String> {
        let deadline = Instant::now() + wait;
        loop {
            match unsafe { events.GetEvent(MF_EVENT_FLAG_NO_WAIT) } {
                Ok(event) => {
                    let kind = mf("event type", unsafe { event.GetType() })?;
                    return Ok(Some(MF_EVENT_TYPE(kind as i32)));
                }
                Err(e) if e.code() == MF_E_NO_EVENTS_AVAILABLE => {
                    if Instant::now() >= deadline {
                        return Ok(None);
                    }
                    std::thread::sleep(Duration::from_millis(1));
                }
                Err(e) => return Err(format!("encoder event: {e}")),
            }
        }
    }

    /// Asynchronous: feeds `sample` once the encoder asks, then waits for
    /// its output. An encoder that asks for the next frame first gets one
    /// frame interval more; past that, the output comes with a later call.
    /// Outputs are handed back in order, one a call, none dropped.
    fn encode_async(
        &mut self,
        events: &IMFMediaEventGenerator,
        sample: &IMFSample,
    ) -> Result<Option<Vec<u8>>, String> {
        while self.inputs_wanted == 0 {
            match Self::next_event(events, ASYNC_WAIT)? {
                Some(e) if e == METransformNeedInput => self.inputs_wanted += 1,
                Some(e) if e == METransformHaveOutput => self.pull_ready()?,
                Some(_) => {}
                None => return Err("the encoder asked for no frame".into()),
            }
        }
        mf("encode", unsafe {
            self.transform.ProcessInput(0, sample, 0)
        })?;
        self.inputs_wanted -= 1;
        let mut wait = ASYNC_WAIT;
        while self.ready.is_empty() {
            match Self::next_event(events, wait)? {
                Some(e) if e == METransformHaveOutput => self.pull_ready()?,
                Some(e) if e == METransformNeedInput => {
                    self.inputs_wanted += 1;
                    wait = Duration::from_secs(1) / self.settings.fps.max(1);
                }
                Some(_) => {}
                None => break,
            }
        }
        Ok(self.ready.pop_front())
    }

    /// The output an asynchronous encoder announced, queued.
    fn pull_ready(&mut self) -> Result<(), String> {
        if let Some(unit) = self.pull_output()? {
            self.ready.push_back(unit);
        }
        Ok(())
    }

    /// Synchronous: one frame in, whatever is ready out.
    fn encode_sync(&mut self, sample: &IMFSample) -> Result<Option<Vec<u8>>, String> {
        mf("encode", unsafe {
            self.transform.ProcessInput(0, sample, 0)
        })?;
        self.pull_output()
    }

    /// One encoded access unit (Annex B), or None when none is ready.
    fn pull_output(&mut self) -> Result<Option<Vec<u8>>, String> {
        loop {
            let sample = if self.provides_samples {
                None
            } else {
                Some(unsafe { output_sample(self.output_size)? })
            };
            let mut buffer = MFT_OUTPUT_DATA_BUFFER {
                dwStreamID: 0,
                pSample: ManuallyDrop::new(sample),
                dwStatus: 0,
                pEvents: ManuallyDrop::new(None),
            };
            let mut status = 0u32;
            let result = unsafe {
                self.transform
                    .ProcessOutput(0, std::slice::from_mut(&mut buffer), &mut status)
            };
            let sample = ManuallyDrop::into_inner(buffer.pSample);
            drop(ManuallyDrop::into_inner(buffer.pEvents));
            match result {
                Ok(()) => {
                    let sample = sample.ok_or("the encoder returned no sample")?;
                    return unsafe { read_sample(&sample) }.map(Some);
                }
                Err(e) if e.code() == MF_E_TRANSFORM_NEED_MORE_INPUT => return Ok(None),
                Err(e) if e.code() == MF_E_TRANSFORM_STREAM_CHANGE => unsafe {
                    // The encoder changed its output type: take the new one.
                    let changed = mf(
                        "new output type",
                        self.transform.GetOutputAvailableType(0, 0),
                    )?;
                    mf(
                        "set the new output type",
                        self.transform.SetOutputType(0, &changed, 0),
                    )?;
                },
                Err(e) => return Err(format!("encoder output: {e}")),
            }
        }
    }

    /// The avcC record from the output type's sequence header, for encoders
    /// that don't repeat SPS/PPS in the stream.
    fn header_config(&self) -> Option<Vec<u8>> {
        let output = unsafe { self.transform.GetOutputCurrentType(0) }.ok()?;
        let size = unsafe { output.GetBlobSize(&MF_MT_MPEG_SEQUENCE_HEADER) }.ok()?;
        let mut header = vec![0u8; size as usize];
        unsafe { output.GetBlob(&MF_MT_MPEG_SEQUENCE_HEADER, &mut header, None) }.ok()?;
        let unit = annexb_to_avcc(&header);
        Some(avcc_config(unit.sps.as_deref()?, unit.pps.as_deref()?))
    }
}

impl VideoEncoder for MfEncoder {
    fn encode(&mut self, frame: &Frame, force_key: bool) -> Result<Option<EncodedFrame>, String> {
        if force_key {
            set_value(
                &self.codec,
                &CODECAPI_AVEncVideoForceKeyFrame,
                VARIANT::from(1u32),
            )?;
        }
        let sample = self.input_sample(frame)?;
        let encoded = match self.events.clone() {
            Some(events) => self.encode_async(&events, &sample),
            None => self.encode_sync(&sample),
        };
        let stream = match encoded {
            Ok(Some(stream)) => stream,
            Ok(None) => return Ok(None),
            Err(e) => {
                if self.activate.is_some() {
                    HARDWARE_FAILED.store(true, Ordering::Relaxed);
                }
                return Err(e);
            }
        };
        let unit = annexb_to_avcc(&stream);
        if let (Some(sps), Some(pps)) = (&unit.sps, &unit.pps) {
            self.config = Some(avcc_config(sps, pps));
        } else if unit.idr && self.config.is_none() {
            self.config = self.header_config();
        }
        Ok(Some(EncodedFrame {
            data: unit.data,
            key: unit.idr,
            config: if unit.idr { self.config.clone() } else { None },
        }))
    }

    fn set_bitrate(&mut self, bits_per_second: u32) {
        match set_value(
            &self.codec,
            &CODECAPI_AVEncCommonMeanBitRate,
            VARIANT::from(bits_per_second),
        ) {
            Ok(()) => self.settings.bitrate = bits_per_second,
            Err(e) => log(Level::Warning, &format!("H.264 bitrate not changed: {e}")),
        }
    }
}

impl Drop for MfEncoder {
    fn drop(&mut self) {
        unsafe {
            let _ = self
                .transform
                .ProcessMessage(MFT_MESSAGE_NOTIFY_END_OF_STREAM, 0);
            let _ = self
                .transform
                .ProcessMessage(MFT_MESSAGE_NOTIFY_END_STREAMING, 0);
            if let Some(activate) = &self.activate {
                let _ = activate.ShutdownObject();
            }
            let _ = MFShutdown();
        }
    }
}

fn log_started(name: &str, settings: EncoderSettings) {
    log(
        Level::Info,
        &format!(
            "H.264 (Media Foundation, {name}) {}x{} at {} fps, {} kbit/s",
            settings.width,
            settings.height,
            settings.fps,
            settings.bitrate / 1000
        ),
    );
}

fn set_value(codec: &ICodecAPI, api: &GUID, value: VARIANT) -> Result<(), String> {
    mf("encoder setting", unsafe { codec.SetValue(api, &value) })
}

/// The hardware H.264 encoders that take NV12, best first.
fn hardware_encoders() -> Vec<IMFActivate> {
    let input = MFT_REGISTER_TYPE_INFO {
        guidMajorType: MFMediaType_Video,
        guidSubtype: MFVideoFormat_NV12,
    };
    let output = MFT_REGISTER_TYPE_INFO {
        guidMajorType: MFMediaType_Video,
        guidSubtype: MFVideoFormat_H264,
    };
    let mut list: *mut Option<IMFActivate> = std::ptr::null_mut();
    let mut count = 0u32;
    let found = unsafe {
        MFTEnumEx(
            MFT_CATEGORY_VIDEO_ENCODER,
            MFT_ENUM_FLAG_HARDWARE | MFT_ENUM_FLAG_SORTANDFILTER,
            Some(&input),
            Some(&output),
            &mut list,
            &mut count,
        )
    };
    if let Err(e) = found {
        log(
            Level::Debug,
            &format!("no hardware H.264 encoders listed: {e}"),
        );
        return Vec::new();
    }
    if list.is_null() {
        return Vec::new();
    }
    let activates = unsafe {
        let entries = std::slice::from_raw_parts_mut(list, count as usize);
        let taken = entries.iter_mut().filter_map(Option::take).collect();
        CoTaskMemFree(Some(list as *const _));
        taken
    };
    activates
}

fn friendly_name(activate: &IMFActivate) -> String {
    let mut name = [0u16; 128];
    let mut length = 0u32;
    match unsafe { activate.GetString(&MFT_FRIENDLY_NAME_Attribute, &mut name, Some(&mut length)) }
    {
        Ok(()) => String::from_utf16_lossy(&name[..length as usize]),
        Err(_) => "hardware".into(),
    }
}

/// A video media type of `subtype` at the settings' size and rate, BT.709
/// limited range, progressive, square pixels.
unsafe fn media_type(
    subtype: &GUID,
    settings: EncoderSettings,
) -> windows::core::Result<IMFMediaType> {
    let t = MFCreateMediaType()?;
    t.SetGUID(&MF_MT_MAJOR_TYPE, &MFMediaType_Video)?;
    t.SetGUID(&MF_MT_SUBTYPE, subtype)?;
    t.SetUINT64(&MF_MT_FRAME_SIZE, pair(settings.width, settings.height))?;
    t.SetUINT64(&MF_MT_FRAME_RATE, pair(settings.fps.max(1), 1))?;
    t.SetUINT64(&MF_MT_PIXEL_ASPECT_RATIO, pair(1, 1))?;
    t.SetUINT32(&MF_MT_INTERLACE_MODE, MFVideoInterlace_Progressive.0 as u32)?;
    t.SetUINT32(&MF_MT_YUV_MATRIX, MFVideoTransferMatrix_BT709.0 as u32)?;
    t.SetUINT32(&MF_MT_VIDEO_PRIMARIES, MFVideoPrimaries_BT709.0 as u32)?;
    t.SetUINT32(&MF_MT_TRANSFER_FUNCTION, MFVideoTransFunc_709.0 as u32)?;
    t.SetUINT32(&MF_MT_VIDEO_NOMINAL_RANGE, MFNominalRange_16_235.0 as u32)?;
    Ok(t)
}

/// Two u32 attribute halves, as MFSetAttributeSize/Ratio pack them.
fn pair(high: u32, low: u32) -> u64 {
    ((high as u64) << 32) | low as u64
}

unsafe fn write_buffer(buffer: &IMFMediaBuffer, bytes: &[u8]) -> Result<(), String> {
    let mut data = std::ptr::null_mut();
    mf("lock input", buffer.Lock(&mut data, None, None))?;
    std::ptr::copy_nonoverlapping(bytes.as_ptr(), data, bytes.len());
    mf("unlock input", buffer.Unlock())?;
    mf("input length", buffer.SetCurrentLength(bytes.len() as u32))
}

unsafe fn output_sample(size: u32) -> Result<IMFSample, String> {
    let buffer = mf("output buffer", MFCreateMemoryBuffer(size))?;
    let sample = mf("output sample", MFCreateSample())?;
    mf("add output buffer", sample.AddBuffer(&buffer))?;
    Ok(sample)
}

unsafe fn read_sample(sample: &IMFSample) -> Result<Vec<u8>, String> {
    let buffer = mf("output data", sample.ConvertToContiguousBuffer())?;
    let mut data = std::ptr::null_mut();
    let mut length = 0u32;
    mf(
        "lock output",
        buffer.Lock(&mut data, None, Some(&mut length)),
    )?;
    let bytes = std::slice::from_raw_parts(data, length as usize).to_vec();
    mf("unlock output", buffer.Unlock())?;
    Ok(bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::screen_capture::frame::{PixelFormat, Pixels};

    /// Runs on Windows: whichever encoder this machine has makes a keyframe
    /// with its configuration, in AVCC.
    #[test]
    fn encodes_a_keyframe_with_its_configuration() {
        let settings = EncoderSettings {
            width: 320,
            height: 180,
            fps: 30,
            bitrate: 1_000_000,
        };
        let mut encoder = MfEncoder::new(settings).unwrap();
        let frame = Frame {
            seq: 1,
            width: 640,
            height: 360,
            captured_at: Instant::now(),
            pixels: Pixels::Cpu {
                data: [40u8, 200, 90, 255].repeat(640 * 360),
                stride: 640 * 4,
                format: PixelFormat::Bgra,
            },
        };
        // An encoder may hold the first frame back: give it a few.
        let first = (0..10)
            .find_map(|_| encoder.encode(&frame, true).unwrap())
            .expect("an encoded frame");
        assert!(first.key);
        assert_eq!(first.config.expect("avcC with the keyframe")[0], 1);
        let length = u32::from_be_bytes(first.data[..4].try_into().unwrap()) as usize;
        assert!(length > 0 && length + 4 <= first.data.len());
    }
}
