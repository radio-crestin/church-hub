//! The voice isolator's model and the runtime that runs it.
//!
//! - **Weights**: Inworld's `denoiser_realtime.safetensors` (Apache-2.0, 233 MB). The server downloads it
//!   (from Hugging Face at `WEIGHTS_URL`, an admin's choice) and says where (`set_paths`); the engine checks
//!   its SHA-256. Never bundled, never downloaded by the engine.
//! - **Graph**: one streaming hop as ONNX (`models/voice-isolator-{cpu,gpu}.onnx`, compiled in, 1.4 MB
//!   each, pinned by SHA-256; how they were made: `models/README.md`), exported from Inworld's model. It
//!   has no weights of its own: each initializer points into the safetensors file by byte offset, so it is
//!   written out beside it (and checked byte for byte before every load) and ONNX Runtime reads both as
//!   one model. The CPU graph scans the bands one by one (a small state that stays in cache), the GPU one
//!   in six wide log-steps (few dispatches).
//! - **Runtime**: ONNX Runtime's shared library, loaded when the first isolator starts (never at engine
//!   start: the engine runs without it), from where the server downloaded it (1.24 with DirectML.dll on
//!   Windows; the engine asks for the 1.24 API), each file checked against the SHA-256 the server pins too
//!   (`models/onnxruntime.json`) before it is loaded. DirectML on Windows (any DirectX 12 GPU), CoreML on
//!   macOS (Apple's GPU and Neural Engine), else its CPU.

use ort::ep;
use ort::session::builder::GraphOptimizationLevel;
use ort::session::Session;
use ort::value::TensorRef;
use std::io::Read;
use std::path::{Path, PathBuf};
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
/// The graphs as `models/export.py` writes them: a test holds the compiled-in bytes to these.
pub const GRAPH_CPU_SHA256: &str = "02b139b28b12b899f639d0960232ab19be8b44e7880371523c2df33c15836d3d";
pub const GRAPH_GPU_SHA256: &str = "16beed14f5e320e46888081ddeafbb9cf878a7c094cc2548727065c9d7173976";
/// ONNX Runtime's files by platform (Node's `process.platform-process.arch`), as the server downloads them.
static RUNTIME_SHA256: &str = include_str!("../../../models/onnxruntime.json");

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

/// Where the server put the weights and ONNX Runtime (it downloads both on an admin's request; nothing
/// is bundled): `fx.configure`'s `modelPath` and `ortLibPath`. Tests and tools: `HOSTFX_VOICE_ISOLATOR_MODEL`
/// and `HOSTFX_ONNXRUNTIME`.
static WEIGHTS_PATH: Mutex<Option<PathBuf>> = Mutex::new(None);
static LIBRARY_PATH: Mutex<Option<PathBuf>> = Mutex::new(None);

/// Says where the weights file (`denoiser_realtime.safetensors`) and ONNX Runtime's library are.
pub fn set_paths(weights: Option<PathBuf>, library: Option<PathBuf>) {
    if let Some(path) = weights {
        *WEIGHTS_PATH.lock().unwrap_or_else(|e| e.into_inner()) = Some(path);
    }
    if let Some(path) = library {
        *LIBRARY_PATH.lock().unwrap_or_else(|e| e.into_inner()) = Some(path);
    }
}

fn configured(slot: &Mutex<Option<PathBuf>>, env: &str) -> Option<PathBuf> {
    slot.lock().unwrap_or_else(|e| e.into_inner()).clone().or_else(|| std::env::var_os(env).filter(|v| !v.is_empty()).map(PathBuf::from))
}

pub const NOT_INSTALLED: &str = "voice isolator model not installed";

/// Both files are where the server said: the model can load.
pub fn installed() -> bool {
    configured(&WEIGHTS_PATH, "HOSTFX_VOICE_ISOLATOR_MODEL").is_some_and(|p| p.is_file()) && library_path().is_some_and(|p| p.is_file())
}

/// A file as it was when its checksum was last checked: a file replaced or changed since is checked again.
#[derive(PartialEq)]
struct Stamp {
    path: PathBuf,
    len: u64,
    modified: Option<std::time::SystemTime>,
}

impl Stamp {
    fn of(path: &Path) -> std::io::Result<Self> {
        let meta = std::fs::metadata(path)?;
        Ok(Self { path: path.to_owned(), len: meta.len(), modified: meta.modified().ok() })
    }
}

static VERIFIED: Mutex<Option<Stamp>> = Mutex::new(None);

/// The weights file, checked by its size and SHA-256 (again whenever its path, size or modification time
/// changes). Blocks: run it off the audio threads.
pub fn weights() -> Result<PathBuf, String> {
    let path = configured(&WEIGHTS_PATH, "HOSTFX_VOICE_ISOLATOR_MODEL").filter(|p| p.is_file()).ok_or(NOT_INSTALLED)?;
    let stamp = Stamp::of(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    let mut verified = VERIFIED.lock().unwrap_or_else(|e| e.into_inner());
    if verified.as_ref() == Some(&stamp) {
        return Ok(path);
    }
    *verified = None;
    if stamp.len != WEIGHTS_BYTES {
        return Err(format!("{NOT_INSTALLED}: {} isn't the whole model", path.display()));
    }
    check_sha256(&path, WEIGHTS_SHA256).map_err(|e| format!("{NOT_INSTALLED}: {e}"))?;
    *verified = Some(stamp);
    Ok(path)
}

/// The file's SHA-256 is `expected`.
fn check_sha256(path: &Path, expected: &str) -> Result<(), String> {
    let sum = sha256_file(path).map_err(|e| format!("{}: {e}", path.display()))?;
    if sum != expected {
        return Err(format!("{} has checksum {sum}, expected {expected}", path.display()));
    }
    Ok(())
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
    Ok(hex(&hasher.finalize()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// The graph for a device, written beside the weights (its initializers name the weights file): rewritten
/// unless the file there is the compiled-in graph byte for byte (1.4 MB: cheap to read on every load).
fn graph_file(dir: &Path, gpu: bool) -> Result<PathBuf, String> {
    let (bytes, name) = if gpu { (GRAPH_GPU, "voice-isolator-gpu") } else { (GRAPH_CPU, "voice-isolator-cpu") };
    // Named by content, so an app update with a new graph never reads an old one.
    use sha2::Digest;
    let tag = hex(&sha2::Sha256::digest(bytes)[..6]);
    let path = dir.join(format!("{name}-{tag}.onnx"));
    if std::fs::read(&path).ok().as_deref() != Some(bytes) {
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

/// Where ONNX Runtime's library is: as the server said, else `HOSTFX_ONNXRUNTIME`.
pub fn library_path() -> Option<PathBuf> {
    configured(&LIBRARY_PATH, "HOSTFX_ONNXRUNTIME")
}

/// This platform's key in `models/onnxruntime.json`, as Node names it (the server writes the same file).
fn platform_key() -> String {
    let os = match std::env::consts::OS {
        "macos" => "darwin",
        "windows" => "win32",
        other => other,
    };
    let arch = match std::env::consts::ARCH {
        "aarch64" => "arm64",
        "x86_64" => "x64",
        other => other,
    };
    format!("{os}-{arch}")
}

/// The pinned SHA-256 of ONNX Runtime's file `name` (`onnxruntime.dll`, `DirectML.dll`…) on this platform.
fn runtime_sha256(name: &str) -> Result<String, String> {
    let pins: serde_json::Value = serde_json::from_str(RUNTIME_SHA256).map_err(|e| format!("models/onnxruntime.json: {e}"))?;
    let key = platform_key();
    pins.get(&key)
        .and_then(|files| files.get(name))
        .and_then(|sum| sum.as_str())
        .map(str::to_owned)
        .ok_or_else(|| format!("{NOT_INSTALLED} (ONNX Runtime has no {name} for {key})"))
}

/// A file of ONNX Runtime's, checked against its pin before it is loaded (loading a library runs its code).
fn check_runtime_file(path: &Path) -> Result<(), String> {
    let name = path.file_name().and_then(|n| n.to_str()).ok_or_else(|| format!("{}: not a file name", path.display()))?;
    check_sha256(path, &runtime_sha256(name)?)
}

static RUNTIME: OnceLock<Result<ort::environment::Environment, String>> = OnceLock::new();

/// ONNX Runtime, loaded once per process.
pub fn runtime() -> Result<&'static ort::environment::Environment, String> {
    RUNTIME
        .get_or_init(|| {
            let path = library_path().filter(|p| p.is_file()).ok_or_else(|| format!("{NOT_INSTALLED} (ONNX Runtime, {LIBRARY})"))?;
            check_runtime_file(&path)?;
            // Its DirectML.dll first, from the same folder: by name, Windows would find the older one in System32.
            #[cfg(windows)]
            if let Some(dml) = path.parent().map(|d| d.join("DirectML.dll")).filter(|p| p.is_file()) {
                check_runtime_file(&dml)?;
                // SAFETY: loading a DLL runs its initialisation; DirectML's is the vendor's, and it stays loaded.
                if let Ok(library) = unsafe { libloading::Library::new(&dml) } {
                    std::mem::forget(library);
                }
            }
            // A library of another API version makes `ort` panic rather than fail: keep that from the caller.
            std::panic::catch_unwind(|| {
                ort::init_from(&path)
                    .map_err(|e| format!("{}: {e}", path.display()))?
                    .with_name("church-hub")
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
/// none or it fails, or the CPU.
pub fn load(prefer_gpu: bool) -> Result<Model, String> {
    let order: Vec<Device> = if prefer_gpu { gpu_kind().into_iter().chain([Device::Cpu]).collect() } else { vec![Device::Cpu] };
    load_on(&order)
}

/// Loads the model on the first of `devices` where it loads and runs a hop.
pub fn load_on(devices: &[Device]) -> Result<Model, String> {
    // The runtime first: without it, no point checking the weights.
    runtime()?;
    let weights = weights()?;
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_compiled_in_graphs_are_the_pinned_ones() {
        use sha2::Digest;
        assert_eq!(hex(&sha2::Sha256::digest(GRAPH_CPU)), GRAPH_CPU_SHA256);
        assert_eq!(hex(&sha2::Sha256::digest(GRAPH_GPU)), GRAPH_GPU_SHA256);
    }

    #[test]
    fn every_platform_the_server_installs_on_has_its_runtime_pinned() {
        let pins: serde_json::Value = serde_json::from_str(RUNTIME_SHA256).unwrap();
        for (platform, files) in [
            ("win32-x64", &["onnxruntime.dll", "DirectML.dll"][..]),
            ("win32-arm64", &["onnxruntime.dll", "DirectML.dll"]),
            ("darwin-arm64", &["libonnxruntime.dylib"]),
            ("linux-x64", &["libonnxruntime.so"]),
            ("linux-arm64", &["libonnxruntime.so"]),
        ] {
            for file in files {
                let sum = pins[platform][file].as_str().unwrap_or_else(|| panic!("no pin for {platform} {file}"));
                assert!(sum.len() == 64 && sum.bytes().all(|b| b.is_ascii_hexdigit()), "{platform} {file}: {sum}");
            }
        }
        // The key the engine looks itself up by is Node's, as the server wrote it.
        if pins.get(platform_key()).is_some() || cfg!(all(target_os = "linux", target_arch = "x86_64")) {
            assert!(runtime_sha256(LIBRARY).is_ok(), "{}", platform_key());
        }
    }

    #[test]
    fn a_runtime_library_that_isnt_the_pinned_one_is_refused() {
        let dir = std::env::temp_dir().join(format!("hostfx-ort-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let library = dir.join(LIBRARY);
        std::fs::write(&library, b"not onnxruntime").unwrap();
        let refused = check_runtime_file(&library);
        std::fs::remove_dir_all(&dir).unwrap();
        assert!(refused.unwrap_err().contains("checksum"));
    }

    #[test]
    fn a_graph_changed_on_disk_is_written_again() {
        let dir = std::env::temp_dir().join(format!("hostfx-graph-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = graph_file(&dir, false).unwrap();
        // Same length, other bytes: what a length check would have let through.
        let mut tampered = GRAPH_CPU.to_vec();
        tampered[100] ^= 0xff;
        std::fs::write(&path, &tampered).unwrap();
        assert_eq!(graph_file(&dir, false).unwrap(), path);
        let back = std::fs::read(&path).unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
        assert!(back == GRAPH_CPU);
    }

    #[test]
    fn a_weights_file_changed_since_it_was_checked_is_checked_again() {
        let dir = std::env::temp_dir().join(format!("hostfx-weights-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join(WEIGHTS_FILE);
        std::fs::write(&path, b"x").unwrap();
        let before = Stamp::of(&path).unwrap();
        std::fs::write(&path, b"xy").unwrap();
        let after = Stamp::of(&path).unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
        assert!(before != after, "a new size is a new stamp");
    }
}
