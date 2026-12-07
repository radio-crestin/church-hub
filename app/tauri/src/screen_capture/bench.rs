//! Measures a share end to end on this machine (needs a desktop session and
//! a running sidecar): `cargo test --lib bench_share -- --ignored --nocapture`.
//!
//! Env: BENCH_SOURCE (`window:<id>`), BENCH_PORT, BENCH_TOKEN (from POST
//! /api/screen-share/start), BENCH_SECS, and for the glass-to-glass probe
//! BENCH_SOURCE_RECT / BENCH_VIEW_RECT (`x,y,w,h` in global points) around a
//! page showing the clock as 12 Gray-coded stripes (4 ms units), and around
//! the same page as the viewer shows it.

use super::capture::{self, CaptureOptions};
use super::frame_hub::FrameHub;
use super::source_id::SourceId;
use super::stream::StreamPublisher;
use std::sync::Arc;
use std::time::{Duration, Instant};

fn env(name: &str) -> Option<String> {
    std::env::var(name).ok().filter(|v| !v.is_empty())
}

fn rect(name: &str) -> Option<[f64; 4]> {
    let v: Vec<f64> = env(name)?
        .split(',')
        .filter_map(|p| p.parse().ok())
        .collect();
    (v.len() == 4).then(|| [v[0], v[1], v[2], v[3]])
}

fn cpu_seconds() -> f64 {
    let mut usage = std::mem::MaybeUninit::<RUsage>::zeroed();
    unsafe { getrusage(0, usage.as_mut_ptr()) };
    let u = unsafe { usage.assume_init() };
    let t = |s: i64, us: i32| s as f64 + us as f64 / 1e6;
    t(u.utime_s, u.utime_us) + t(u.stime_s, u.stime_us)
}

/// macOS `struct rusage` (timeval = i64 seconds, i32 microseconds).
#[repr(C)]
struct RUsage {
    utime_s: i64,
    utime_us: i32,
    _p1: i32,
    stime_s: i64,
    stime_us: i32,
    _p2: i32,
    _rest: [i64; 14],
}

extern "C" {
    fn getrusage(who: i32, usage: *mut RUsage) -> i32;
}

/// The page's clock (4 ms units, mod 4096) from its 12 Gray-coded stripes.
fn clock_units(stripes: impl Iterator<Item = bool>) -> u32 {
    let gray = stripes.fold(0u32, |acc, white| (acc << 1) | white as u32);
    (0..12).fold(0, |n, i| n ^ (gray >> i))
}

/// One screen snapshot: (source clock - viewer clock) in ms.
fn probe(monitor: &xcap::Monitor, source: [f64; 4], view: [f64; 4]) -> Option<f64> {
    let image = monitor.capture_image().ok()?;
    let (ox, oy) = (monitor.x().ok()? as f64, monitor.y().ok()? as f64);
    let scale = image.width() as f64 / monitor.width().ok()? as f64;
    let read = |r: [f64; 4]| {
        clock_units((0..12).map(|i| {
            let x = ((r[0] + r[2] * (i as f64 + 0.5) / 12.0 - ox) * scale) as u32;
            let y = ((r[1] + r[3] * 0.4 - oy) * scale) as u32;
            let p = image.get_pixel(x.min(image.width() - 1), y.min(image.height() - 1));
            (p[0] as u32 + p[1] as u32 + p[2] as u32) > 384
        }))
    };
    let (s, v) = (read(source), read(view));
    if env("BENCH_VERBOSE").is_some() {
        println!("probe src={s} view={v}");
    }
    Some(((s + 4096 - v) % 4096) as f64 * 4.0)
}

fn percentile(sorted: &[f64], p: f64) -> f64 {
    sorted[((sorted.len() - 1) as f64 * p).round() as usize]
}

#[test]
#[ignore]
fn bench_share() {
    let source: SourceId = env("BENCH_SOURCE").expect("BENCH_SOURCE").parse().unwrap();
    let port: u16 = env("BENCH_PORT").expect("BENCH_PORT").parse().unwrap();
    let token = env("BENCH_TOKEN").expect("BENCH_TOKEN");
    let secs: u64 = env("BENCH_SECS").map_or(10, |s| s.parse().unwrap());
    let fps: u32 = env("BENCH_FPS").map_or(60, |s| s.parse().unwrap());

    let hub = Arc::new(FrameHub::default());
    let options = CaptureOptions { fps, cursor: true };
    let capture = capture::start(source, options, hub.clone(), |_| {}).unwrap();
    let publisher = StreamPublisher::start(hub.clone(), port, token, fps).unwrap();
    std::thread::sleep(Duration::from_secs(2));

    // Phase 1: fps and CPU, nothing else running in this process.
    let (cpu0, t0) = (cpu_seconds(), Instant::now());
    let first = hub.latest().map_or(0, |f| f.seq);
    std::thread::sleep(Duration::from_secs(secs));
    let elapsed = t0.elapsed().as_secs_f64();
    let frames = hub.latest().map_or(0, |f| f.seq) - first;
    let cpu = (cpu_seconds() - cpu0) / elapsed * 100.0;
    let size = hub.latest().map(|f| (f.width, f.height));
    println!(
        "BENCH fps={:.1} cpu={cpu:.0}% (of one core) frame={size:?}",
        frames as f64 / elapsed
    );

    // Phase 2: glass-to-glass, from screen snapshots.
    if let (Some(src), Some(view)) = (rect("BENCH_SOURCE_RECT"), rect("BENCH_VIEW_RECT")) {
        let monitor = xcap::Monitor::from_point(src[0] as i32 + 5, src[1] as i32 + 5).unwrap();
        let mut samples: Vec<f64> = (0..40)
            .filter_map(|_| {
                std::thread::sleep(Duration::from_millis(97));
                probe(&monitor, src, view)
            })
            .collect();
        samples.sort_by(f64::total_cmp);
        println!(
            "BENCH glass-to-glass ms: median={:.0} p10={:.0} p90={:.0} n={}",
            percentile(&samples, 0.5),
            percentile(&samples, 0.1),
            percentile(&samples, 0.9),
            samples.len()
        );
    }
    capture.stop();
    publisher.stop();
}

/// Encode cost per frame of each H.264 encoder on moving synthetic frames:
/// `cargo test --release --lib bench_encoders -- --ignored --nocapture`.
#[test]
#[ignore]
fn bench_encoders() {
    use super::frame::{Frame, PixelFormat, Pixels};
    use super::stream::h264::{
        new_encoder, openh264::SoftwareEncoder, EncoderSettings, VideoEncoder,
    };

    let frame = |seq: u64, (w, h): (u32, u32)| {
        let mut data = vec![0u8; (w * h * 4) as usize];
        for (i, px) in data.chunks_exact_mut(4).enumerate() {
            let (x, y) = (i as u32 % w, i as u32 / w);
            let v = ((x + y + seq as u32 * 8) % 256) as u8;
            px.copy_from_slice(&[v, 255 - v, (x / 8) as u8, 255]);
        }
        Frame {
            seq,
            width: w,
            height: h,
            captured_at: Instant::now(),
            pixels: Pixels::Cpu {
                data,
                stride: (w * 4) as usize,
                format: PixelFormat::Bgra,
            },
        }
    };
    let run = |name: &str, mut encoder: Box<dyn VideoEncoder>, size: (u32, u32)| {
        let frames: Vec<Frame> = (0..30).map(|i| frame(i, size)).collect();
        let (cpu0, t0) = (cpu_seconds(), Instant::now());
        for (i, f) in frames.iter().enumerate() {
            encoder.encode(f, i == 0).unwrap();
        }
        let n = frames.len() as f64;
        println!(
            "BENCH {name} {}x{}: {:.1} ms/frame wall, {:.1} ms/frame CPU",
            size.0,
            size.1,
            t0.elapsed().as_secs_f64() * 1000.0 / n,
            (cpu_seconds() - cpu0) * 1000.0 / n
        );
    };
    for size in [(1920, 1080), (3840, 2160)] {
        let settings = EncoderSettings {
            width: size.0,
            height: size.1,
            fps: 30,
            bitrate: 8_000_000,
        };
        run("VideoToolbox", new_encoder(settings).unwrap(), size);
        run(
            "OpenH264",
            Box::new(SoftwareEncoder::new(settings).unwrap()),
            size,
        );
    }
}
