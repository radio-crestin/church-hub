//! The voice isolator's model and the runtime that runs it.
//!
//! - **Weights**: Inworld's `denoiser_realtime.safetensors` (Apache-2.0, 233 MB), downloaded once from
//!   Hugging Face at a pinned revision and checked by its SHA-256, into `<data dir>/models/voice-isolator`.
//! - **Graph**: one streaming hop as ONNX (`models/voice-isolator-{cpu,gpu}.onnx`, compiled in, 1.4 MB
//!   each), made by scripts/voice-isolator/export_onnx.py. It has no weights of its own: each initializer
//!   points into the safetensors file by byte offset, so it is written out beside it and ONNX Runtime
//!   reads both as one model. The CPU graph scans the bands one by one (a small state that stays in
//!   cache), the GPU one in six wide log-steps (few dispatches).
//! - **Runtime**: ONNX Runtime's shared library, loaded when the first isolator starts (never at app
//!   start: the app runs without it), from beside the app or its installed server (scripts/onnxruntime.ts
//!   ships it: 1.24 with DirectML.dll on Windows, 1.32 elsewhere; the engine asks for the 1.24 API). DirectML on Windows (any DirectX 12 GPU), CoreML on macOS
//!   (Apple's GPU and Neural Engine), else its CPU.

use ort::ep;
use ort::session::builder::GraphOptimizationLevel;
use ort::session::Session;
use ort::value::TensorRef;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::Instant;

pub const WEIGHTS_FILE: &str = "denoiser_realtime.safetensors";
/// voice-isolator-v1-realtime at the revision Inworld's own package pins (registry.py).
pub const WEIGHTS_URL: &str =
    "https://huggingface.co/inworld/voice-isolator/resolve/9b0285b3fe8403aa8e2f1dbb2165a80a4294c970/denoiser_realtime.safetensors";
pub const WEIGHTS_SHA256: &str = "76598f05523c0669e76562a8b2f31c9d395fca316e80c907ee11775e7497ae0f";
pub const WEIGHTS_BYTES: u64 = 232_780_800;

static GRAPH_CPU: &[u8] = include_bytes!("../../../models/voice-isolator-cpu.onnx");
static GRAPH_GPU: &[u8] = include_bytes!("../../../models/voice-isolator-gpu.onnx");

pub const N_FFT: usize = 2048;
pub const HOP: usize = 480;
pub const BINS: usize = N_FFT / 2 + 1;
/// Frames the decoder's output for a frame is read later (20 ms, the model's default position).
pub const LOOKAHEAD: usize = 2;
/// The time attention's past, in frames: 0.48 s of the 12 s it was trained with. Measured on noisy
/// speech (docs/voice-isolator.md): 14.45 dB SI-SDR against 14.63 dB with the whole 12 s, for a state
/// 25 times smaller to carry each hop.
pub const CACHE: usize = 48;
const ATTENTION_BLOCKS: usize = 4;
const MAMBA_BLOCKS: usize = 3;
const BANDS: usize = 46;
const HEADS: usize = 8;
const HEAD_DIM: usize = 64;
const INNER: usize = 1024;
const CONV_TAIL: usize = 3;
const STATE: usize = 16;
/// One frame's keys (or values) in one attention block.
const ROW: usize = BANDS * HEADS * HEAD_DIM;
const KV: usize = ATTENTION_BLOCKS * BANDS * HEADS * CACHE * HEAD_DIM;
const CONV: usize = MAMBA_BLOCKS * BANDS * INNER * CONV_TAIL;
const SSM: usize = MAMBA_BLOCKS * BANDS * INNER * STATE;
const MASKED: f32 = -1e9;

/// Where the isolator runs.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Device {
    DirectMl,
    CoreMl,
    Cpu,
}

impl Device {
    pub fn is_gpu(self) -> bool {
        self != Device::Cpu
    }
}

// ---- Files ----

static MODEL_ROOT: OnceLock<PathBuf> = OnceLock::new();
static LIBRARY_DIRS: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

/// Where models are kept: the app sets `<data dir>/models` at start.
pub fn set_model_root(dir: PathBuf) {
    let _ = MODEL_ROOT.set(dir);
    ALLOW_DOWNLOAD.store(true, Ordering::Relaxed);
}

/// Folders to look in for ONNX Runtime besides the executable's (the app adds its installed server's).
pub fn add_library_dir(dir: PathBuf) {
    let mut dirs = LIBRARY_DIRS.lock().unwrap_or_else(|e| e.into_inner());
    if !dirs.contains(&dir) {
        dirs.push(dir);
    }
}

/// `AI_MIXING_MODELS`, else what the app set, else the data dir the app and server share.
pub fn model_dir() -> PathBuf {
    let root = std::env::var_os("AI_MIXING_MODELS")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| MODEL_ROOT.get().cloned())
        .unwrap_or_else(|| data_dir().join("models"));
    root.join("voice-isolator")
}

/// The app's data dir, as `paths::workdir()` in the app resolves it (the engine has no `dirs`).
fn data_dir() -> PathBuf {
    let env = |name: &str| std::env::var_os(name).filter(|v| !v.is_empty()).map(PathBuf::from);
    if let Some(dir) = env("AI_MIXING_WORKDIR") {
        return dir;
    }
    let base = if cfg!(windows) {
        env("APPDATA")
    } else if cfg!(target_os = "macos") {
        env("HOME").map(|h| h.join("Library").join("Application Support"))
    } else {
        env("XDG_DATA_HOME").or_else(|| env("HOME").map(|h| h.join(".local").join("share")))
    };
    base.unwrap_or_else(std::env::temp_dir).join("ai-mixing")
}

/// Download progress of the weights, in tenths of a percent (shared: one download for every isolator).
pub static DOWNLOAD_PERMILLE: AtomicU32 = AtomicU32::new(0);
static DOWNLOADING: AtomicBool = AtomicBool::new(false);
/// Whether the app may download the weights: it says so (`set_model_root`); tests and tools only
/// with `AI_MIXING_MODELS_DOWNLOAD=1`, so a test run never fetches 233 MB by itself.
static ALLOW_DOWNLOAD: AtomicBool = AtomicBool::new(false);

/// Whether the weights are downloading now.
pub fn is_downloading() -> bool {
    DOWNLOADING.load(Ordering::Relaxed)
}
static DOWNLOAD: Mutex<bool> = Mutex::new(false);

/// The weights file, downloaded and checked first if it isn't there yet. Blocks: run it off the audio
/// threads. One download at a time; the others wait for it and use its file.
pub fn ensure_weights() -> Result<PathBuf, String> {
    let dir = model_dir();
    let path = dir.join(WEIGHTS_FILE);
    let mut verified = DOWNLOAD.lock().unwrap_or_else(|e| e.into_inner());
    if path.is_file() && std::fs::metadata(&path).map(|m| m.len()).unwrap_or(0) == WEIGHTS_BYTES {
        if *verified || sha256_file(&path).map_err(|e| e.to_string())? == WEIGHTS_SHA256 {
            *verified = true;
            return Ok(path);
        }
    }
    if !ALLOW_DOWNLOAD.load(Ordering::Relaxed) && std::env::var("AI_MIXING_MODELS_DOWNLOAD").as_deref() != Ok("1") {
        return Err(format!("The voice isolator's model isn't in {} (downloads are off here: AI_MIXING_MODELS_DOWNLOAD=1)", dir.display()));
    }
    std::fs::create_dir_all(&dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let part = dir.join(format!("{WEIGHTS_FILE}.part"));
    DOWNLOADING.store(true, Ordering::Relaxed);
    let fetched = download(WEIGHTS_URL, &part);
    DOWNLOADING.store(false, Ordering::Relaxed);
    fetched.map_err(|e| format!("Downloading the voice isolator's model: {e}"))?;
    let sum = sha256_file(&part).map_err(|e| e.to_string())?;
    if sum != WEIGHTS_SHA256 {
        let _ = std::fs::remove_file(&part);
        return Err(format!("The downloaded model's checksum is {sum}, expected {WEIGHTS_SHA256}"));
    }
    std::fs::rename(&part, &path).map_err(|e| format!("{}: {e}", path.display()))?;
    *verified = true;
    Ok(path)
}

fn download(url: &str, to: &Path) -> Result<(), String> {
    DOWNLOAD_PERMILLE.store(0, Ordering::Relaxed);
    let response = ureq::get(url).call().map_err(|e| e.to_string())?;
    let mut body = response.into_body();
    let mut reader = body.as_reader();
    let mut file = std::fs::File::create(to).map_err(|e| format!("{}: {e}", to.display()))?;
    let mut buffer = vec![0u8; 1 << 20];
    let mut written = 0u64;
    loop {
        let n = reader.read(&mut buffer).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        file.write_all(&buffer[..n]).map_err(|e| e.to_string())?;
        written += n as u64;
        DOWNLOAD_PERMILLE.store((written * 1000 / WEIGHTS_BYTES).min(1000) as u32, Ordering::Relaxed);
    }
    file.sync_all().map_err(|e| e.to_string())
}

fn sha256_file(path: &Path) -> std::io::Result<String> {
    use sha2::Digest;
    let mut file = std::fs::File::open(path)?;
    let mut hasher = sha2::Sha256::new();
    let mut buffer = vec![0u8; 1 << 20];
    loop {
        let n = file.read(&mut buffer)?;
        if n == 0 {
            break;
        }
        hasher.update(&buffer[..n]);
    }
    Ok(hasher.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

/// The graph for a device, written beside the weights (its initializers name the weights file).
fn graph_file(dir: &Path, gpu: bool) -> Result<PathBuf, String> {
    let (bytes, name) = if gpu { (GRAPH_GPU, "voice-isolator-gpu") } else { (GRAPH_CPU, "voice-isolator-cpu") };
    // By content, so an app update with a new graph never reads an old one.
    use sha2::Digest;
    let tag: String = sha2::Sha256::digest(bytes).iter().take(6).map(|b| format!("{b:02x}")).collect();
    let path = dir.join(format!("{name}-{tag}.onnx"));
    if std::fs::metadata(&path).map(|m| m.len()).ok() != Some(bytes.len() as u64) {
        let part = dir.join(format!("{name}-{tag}.onnx.part"));
        std::fs::write(&part, bytes).and_then(|()| std::fs::rename(&part, &path)).map_err(|e| format!("{}: {e}", path.display()))?;
    }
    Ok(path)
}

// ---- Runtime ----

#[cfg(windows)]
const LIBRARY: &str = "onnxruntime.dll";
#[cfg(target_os = "macos")]
const LIBRARY: &str = "libonnxruntime.dylib";
#[cfg(all(unix, not(target_os = "macos")))]
const LIBRARY: &str = "libonnxruntime.so";

/// Where ONNX Runtime's library is: `AI_MIXING_ONNXRUNTIME`, else beside the executable (or the folder
/// above it: test binaries run from target/<profile>/deps), else the app's installed server.
pub fn library_path() -> Option<PathBuf> {
    if let Some(path) = std::env::var_os("AI_MIXING_ONNXRUNTIME").filter(|v| !v.is_empty()) {
        return Some(PathBuf::from(path));
    }
    let mut dirs = Vec::new();
    if let Some(exe_dir) = std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf)) {
        dirs.push(exe_dir.clone());
        if let Some(up) = exe_dir.parent() {
            dirs.push(up.to_path_buf());
        }
    }
    dirs.extend(LIBRARY_DIRS.lock().unwrap_or_else(|e| e.into_inner()).iter().cloned());
    dirs.into_iter().map(|d| d.join(LIBRARY)).find(|p| p.is_file())
}

static RUNTIME: OnceLock<Result<ort::environment::Environment, String>> = OnceLock::new();

/// ONNX Runtime, loaded once per process.
pub fn runtime() -> Result<&'static ort::environment::Environment, String> {
    RUNTIME
        .get_or_init(|| {
            let path = library_path().ok_or_else(|| format!("ONNX Runtime ({LIBRARY}) is not installed beside the app"))?;
            // Its DirectML.dll first, from the same folder: by name, Windows would find the older one in System32.
            #[cfg(windows)]
            if let Some(dml) = path.parent().map(|d| d.join("DirectML.dll")).filter(|p| p.is_file()) {
                // SAFETY: loading a DLL runs its initialisation; DirectML's is the vendor's, and it stays loaded.
                if let Ok(library) = unsafe { libloading::Library::new(&dml) } {
                    std::mem::forget(library);
                }
            }
            // A library of another API version makes `ort` panic rather than fail: keep that from the caller.
            std::panic::catch_unwind(|| {
                ort::init_from(&path)
                    .map_err(|e| format!("{}: {e}", path.display()))?
                    .with_name("ai-mixing")
                    .with_telemetry(false)
                    .build()
                    .map_err(|e| e.to_string())
            })
            .unwrap_or_else(|_| Err(format!("{}: not a usable ONNX Runtime", path.display())))
        })
        .as_ref()
        .map_err(Clone::clone)
}

/// The GPU this platform's runtime can use, if any.
pub fn gpu_kind() -> Option<Device> {
    if cfg!(windows) {
        Some(Device::DirectMl)
    } else if cfg!(target_os = "macos") {
        Some(Device::CoreMl)
    } else {
        None
    }
}

fn session(weights: &Path, device: Device) -> Result<Session, String> {
    let env = runtime()?;
    let dir = weights.parent().unwrap_or(Path::new("."));
    let graph = graph_file(dir, device.is_gpu())?;
    let e = |e: ort::Error| e.to_string();
    let mut builder = Session::builder(env).map_err(e)?.with_optimization_level(GraphOptimizationLevel::All).map_err(|x| x.to_string())?;
    builder = match device {
        Device::Cpu => {
            // Its own threads, half the cores at most: the mix and the other inserts keep theirs.
            let threads = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).div_ceil(2).clamp(1, 8);
            // `ort` asks ONNX Runtime to pick the most efficient device by itself (CoreML on a Mac): the CPU, here.
            builder
                .with_intra_threads(threads)
                .and_then(|b| b.with_auto_device(ort::session::builder::AutoDevicePolicy::PreferCPU))
                .map_err(|x| x.to_string())?
        }
        // DirectML needs sequential execution and no memory patterns.
        Device::DirectMl => builder
            .with_parallel_execution(false)
            .and_then(|b| b.with_memory_pattern(false))
            .and_then(|b| b.with_execution_providers([ep::DirectML::default()
                .with_performance_preference(ep::directml::PerformancePreference::HighPerformance)
                .build()
                .error_on_failure()]))
            .map_err(|x| x.to_string())?,
        // No model cache directory: with one, ONNX Runtime 1.32's CoreML provider mixed up the two graphs' outputs.
        Device::CoreMl => {
            builder
                .with_execution_providers([ep::CoreML::default()
                    .with_model_format(ep::coreml::ModelFormat::MLProgram)
                    .with_compute_units(ep::coreml::ComputeUnits::All)
                    .build()
                    .error_on_failure()])
                .map_err(|x| x.to_string())?
        }
    };
    builder.commit_from_file(&graph).map_err(|x| x.to_string())
}

// ---- The stream ----

/// The model at its streaming position: one `step` per 10 ms hop, its state carried here.
pub struct Model {
    session: Session,
    pub device: Device,
    spectrum: Vec<f32>,
    rope: Vec<f32>,
    keys: Vec<f32>,
    values: Vec<f32>,
    past: Vec<f32>,
    conv: Vec<f32>,
    ssm: Vec<f32>,
    /// The decoder's raw output for the last hop [BINS × 4].
    pub raw: Vec<f32>,
    inv_freq: [f64; HEAD_DIM / 2],
    position: u64,
}

impl Model {
    /// Loads the model on `device` (the weights must be there: `ensure_weights`).
    pub fn load(weights: &Path, device: Device) -> Result<Self, String> {
        let session = session(weights, device)?;
        let mut inv_freq = [0.0; HEAD_DIM / 2];
        for (i, f) in inv_freq.iter_mut().enumerate() {
            *f = 10000f64.powf(-(i as f64) / (HEAD_DIM / 2) as f64);
        }
        let mut model = Self {
            session,
            device,
            spectrum: vec![0.0; BINS * 2],
            rope: vec![0.0; HEAD_DIM],
            keys: vec![0.0; KV],
            values: vec![0.0; KV],
            past: vec![MASKED; CACHE],
            conv: vec![0.0; CONV],
            ssm: vec![0.0; SSM],
            raw: vec![0.0; BINS * 4],
            inv_freq,
            position: 0,
        };
        model.reset();
        Ok(model)
    }

    /// Back to the start of a stream.
    pub fn reset(&mut self) {
        self.keys.fill(0.0);
        self.values.fill(0.0);
        self.past.fill(MASKED);
        self.conv.fill(0.0);
        self.ssm.fill(0.0);
        self.raw.fill(0.0);
        self.position = 0;
    }

    /// One hop: `spectrum` is the windowed rFFT of the newest frame, interleaved (re, im) per bin.
    /// Leaves the decoder's output in `raw`.
    pub fn step(&mut self, spectrum: &[f32]) -> Result<(), String> {
        self.spectrum.copy_from_slice(spectrum);
        // Rotary angles of this frame's absolute position, in f64: keys in the ring keep theirs.
        let p = self.position as f64;
        for (i, f) in self.inv_freq.iter().enumerate() {
            let (s, c) = (p * f).sin_cos();
            self.rope[i] = c as f32;
            self.rope[HEAD_DIM / 2 + i] = s as f32;
        }
        let e = |e: ort::Error| e.to_string();
        let outputs = self
            .session
            .run(ort::inputs![
                "spectrum" => TensorRef::from_array_view(([1usize, BINS, 2], &self.spectrum[..])).map_err(e)?,
                "rope" => TensorRef::from_array_view(([1usize, 2, HEAD_DIM / 2], &self.rope[..])).map_err(e)?,
                "keys" => TensorRef::from_array_view(([ATTENTION_BLOCKS, BANDS, HEADS, CACHE, HEAD_DIM], &self.keys[..])).map_err(e)?,
                "values" => TensorRef::from_array_view(([ATTENTION_BLOCKS, BANDS, HEADS, CACHE, HEAD_DIM], &self.values[..])).map_err(e)?,
                "past" => TensorRef::from_array_view(([1usize, CACHE], &self.past[..])).map_err(e)?,
                "conv" => TensorRef::from_array_view(([MAMBA_BLOCKS, BANDS, INNER, CONV_TAIL], &self.conv[..])).map_err(e)?,
                "ssm" => TensorRef::from_array_view(([MAMBA_BLOCKS, BANDS, INNER, STATE], &self.ssm[..])).map_err(e)?,
            ])
            .map_err(e)?;
        let get = |name: &str| -> Result<&[f32], String> {
            outputs.get(name).ok_or_else(|| format!("no output {name}"))?.try_extract_tensor::<f32>().map(|(_, d)| d).map_err(|x| x.to_string())
        };
        self.raw.copy_from_slice(get("raw")?);
        // The new frame's keys and values go in the ring's slot for its position.
        let slot = (self.position % CACHE as u64) as usize;
        let (new_keys, new_values) = (get("new_keys")?, get("new_values")?);
        for block in 0..ATTENTION_BLOCKS {
            for bh in 0..BANDS * HEADS {
                let from = (block * BANDS * HEADS + bh) * HEAD_DIM;
                let to = ((block * BANDS * HEADS + bh) * CACHE + slot) * HEAD_DIM;
                self.keys[to..to + HEAD_DIM].copy_from_slice(&new_keys[from..from + HEAD_DIM]);
                self.values[to..to + HEAD_DIM].copy_from_slice(&new_values[from..from + HEAD_DIM]);
            }
        }
        debug_assert_eq!(new_keys.len(), ATTENTION_BLOCKS * ROW);
        self.past[slot] = 0.0;
        self.conv.copy_from_slice(get("conv_out")?);
        self.ssm.copy_from_slice(get("ssm_out")?);
        self.position += 1;
        Ok(())
    }
}

/// Loads the model where the user asked: this platform's GPU, falling back to the CPU when there is
/// none or it fails, or the CPU. Downloads the weights first if needed.
pub fn load(prefer_gpu: bool) -> Result<Model, String> {
    let order: Vec<Device> = if prefer_gpu { gpu_kind().into_iter().chain([Device::Cpu]).collect() } else { vec![Device::Cpu] };
    load_on(&order)
}

/// Loads the model on the first of `devices` where it loads and runs a hop.
pub fn load_on(devices: &[Device]) -> Result<Model, String> {
    // The runtime first: without it, no point downloading the weights.
    runtime()?;
    let weights = ensure_weights()?;
    let mut errors = Vec::new();
    for &device in devices {
        match Model::load(&weights, device).and_then(|mut m| m.step(&[0.0; BINS * 2]).map(|()| m)) {
            Ok(mut model) => {
                model.reset();
                if !errors.is_empty() {
                    eprintln!("voice-isolator: on {device:?} ({})", errors.join("; "));
                }
                return Ok(model);
            }
            Err(e) => errors.push(format!("{device:?}: {e}")),
        }
    }
    Err(errors.join("; "))
}

/// Median time of `hops` steps on silence, after a warm-up: what a hop costs on this device.
pub fn time_hop(model: &mut Model, hops: usize) -> Result<std::time::Duration, String> {
    let spectrum = vec![0.0f32; BINS * 2];
    for _ in 0..3 {
        model.step(&spectrum)?;
    }
    let mut times = Vec::with_capacity(hops);
    for _ in 0..hops {
        let started = Instant::now();
        model.step(&spectrum)?;
        times.push(started.elapsed());
    }
    model.reset();
    times.sort();
    Ok(times[times.len() / 2])
}
