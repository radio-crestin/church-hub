//! The installed plugins the engine can host: found in the standard VST3 and CLAP folders (and any
//! the user adds), each bundle probed by the plugin host in its own process. A bundle whose probe
//! crashes or hangs goes on the blocklist and isn't loaded again until the user unblocks it.
//!
//! Scanned only when asked (an admin's "Scan for plug-ins"), never at startup. The result is cached
//! (plugins.json in the engine's data folder): a rescan only probes bundles that are new or changed
//! since (their path, modification time and size).

use super::host_command;
use super::job_object;
use super::low_priority::low_priority;
use super::protocol::{Format, PluginDescription, ScanOutput, SCAN};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const PROBE_TIMEOUT: Duration = Duration::from_secs(30);
/// The most a scan may print: its answer (a bundle's plug-ins, one JSON line), and the tail of its log kept for
/// the reason it failed. More is drained and dropped, and a longer answer fails the bundle.
const SCAN_OUTPUT_MAX: usize = 16 << 20;
const SCAN_LOG_KEPT: usize = 64 << 10;
const PARALLEL_PROBES: usize = 4;
/// How deep vendor folders may nest bundles.
const MAX_DEPTH: usize = 5;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Blocked {
    pub path: String,
    /// Why: "crashed while being scanned (signal 11)", "didn't answer within 30 s".
    pub reason: String,
    pub at: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BundleRecord {
    modified: u64,
    /// Bytes in the bundle (its files, for a folder bundle): a plugin updated in place with its old date still shows.
    #[serde(default)]
    size: u64,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Data {
    plugins: Vec<PluginDescription>,
    bundles: BTreeMap<String, BundleRecord>,
    blocked: Vec<Blocked>,
    /// Folders the user added to the standard ones.
    folders: Vec<String>,
    scanned_at: Option<u64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Folder {
    pub path: String,
    pub format: Option<Format>,
    /// One of the system's standard plugin folders (else added by the user).
    pub standard: bool,
    pub exists: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogView {
    /// Effects first, then instruments and the rest, by name.
    pub plugins: Vec<PluginDescription>,
    pub blocked: Vec<Blocked>,
    pub folders: Vec<Folder>,
    pub scanning: bool,
    /// Bundles probed so far and in all, while scanning.
    pub progress: (usize, usize),
    pub scanned_at: Option<u64>,
    /// Whether this build can host plugins at all.
    pub available: bool,
}

/// Probes one bundle: its plugins, or why it was blocked.
pub type Probe = fn(&Path) -> Result<Vec<PluginDescription>, String>;

pub struct Catalog {
    store: Option<PathBuf>,
    data: Mutex<Data>,
    scanning: AtomicBool,
    done: AtomicUsize,
    total: AtomicUsize,
    probe: Probe,
    /// Whether scanning is possible (a plugin host to probe with).
    can_scan: fn() -> bool,
}

impl Catalog {
    /// The catalog saved at `store` (or an empty one).
    pub fn load(store: Option<PathBuf>) -> Arc<Self> {
        Self::with_probe(store, probe, || host_command().is_some())
    }

    /// A catalog probing with `probe` (tests).
    pub fn with_probe(store: Option<PathBuf>, probe: Probe, can_scan: fn() -> bool) -> Arc<Self> {
        let data = store.as_deref().and_then(|p| std::fs::read(p).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
        Arc::new(Self {
            store,
            data: Mutex::new(data),
            scanning: AtomicBool::new(false),
            done: AtomicUsize::new(0),
            total: AtomicUsize::new(0),
            probe,
            can_scan,
        })
    }

    fn lock(&self) -> MutexGuard<'_, Data> {
        self.data.lock().unwrap_or_else(|p| p.into_inner())
    }

    fn save(&self, data: &Data) {
        let Some(path) = &self.store else { return };
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let temp = path.with_extension("json.tmp");
        if let Ok(bytes) = serde_json::to_vec_pretty(data) {
            if std::fs::write(&temp, bytes).is_ok() {
                let _ = std::fs::rename(&temp, path);
            }
        }
    }

    pub fn view(&self) -> CatalogView {
        let data = self.lock();
        let mut plugins = data.plugins.clone();
        plugins.sort_by(|a, b| b.effect.cmp(&a.effect).then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase())));
        let mut folders: Vec<Folder> = standard_folders()
            .into_iter()
            .map(|(path, format)| Folder { exists: path.is_dir(), path: path.to_string_lossy().into_owned(), format: Some(format), standard: true })
            .collect();
        folders.extend(data.folders.iter().map(|path| Folder { exists: Path::new(path).is_dir(), path: path.clone(), format: None, standard: false }));
        CatalogView {
            plugins,
            blocked: data.blocked.clone(),
            folders,
            scanning: self.scanning.load(Ordering::Relaxed),
            progress: (self.done.load(Ordering::Relaxed), self.total.load(Ordering::Relaxed)),
            scanned_at: data.scanned_at,
            available: (self.can_scan)(),
        }
    }

    pub fn plugins(&self) -> Vec<PluginDescription> {
        self.lock().plugins.clone()
    }

    /// The plugin with this effect id ("vst3:…", "clap:…").
    pub fn find(&self, effect_id: &str) -> Option<PluginDescription> {
        let (format, uid) = Format::parse_effect_id(effect_id)?;
        self.lock().plugins.iter().find(|p| p.format == format && p.uid == uid).cloned()
    }

    pub fn is_blocked(&self, path: &str) -> bool {
        self.lock().blocked.iter().any(|b| b.path == path)
    }

    /// Takes a bundle off the blocklist; the next scan probes it again.
    pub fn unblock(&self, path: &str) -> Result<(), String> {
        let mut data = self.lock();
        let before = data.blocked.len();
        data.blocked.retain(|b| b.path != path);
        if data.blocked.len() == before {
            return Err(format!("\"{path}\" isn't blocked"));
        }
        data.bundles.remove(path);
        self.save(&data);
        Ok(())
    }

    /// Adds a bundle to the blocklist (it crashed when loaded in a slot, or the user asked).
    pub fn block(&self, path: &str, reason: &str) {
        let mut data = self.lock();
        data.blocked.retain(|b| b.path != path);
        data.blocked.push(Blocked { path: path.to_owned(), reason: reason.to_owned(), at: now() });
        data.plugins.retain(|p| p.path != path);
        self.save(&data);
    }

    /// The folders searched besides the standard ones.
    pub fn set_folders(&self, folders: Vec<String>) {
        let mut data = self.lock();
        data.folders = folders.into_iter().filter(|f| !f.trim().is_empty()).collect();
        self.save(&data);
    }

    pub fn scanning(&self) -> bool {
        self.scanning.load(Ordering::Relaxed)
    }

    /// Scans in the background unless a scan runs already. `force` probes every bundle again
    /// (not the blocked ones).
    pub fn scan(self: &Arc<Self>, force: bool) -> Result<(), String> {
        if !(self.can_scan)() {
            return Err("This build can't host plugins (no plugin host)".into());
        }
        if self.scanning.swap(true, Ordering::AcqRel) {
            return Ok(());
        }
        let this = self.clone();
        std::thread::Builder::new()
            .name("plugin-scan".into())
            .spawn(move || {
                this.run_scan(force);
                this.scanning.store(false, Ordering::Release);
            })
            .map_err(|e| {
                self.scanning.store(false, Ordering::Release);
                e.to_string()
            })?;
        Ok(())
    }

    /// Scans and waits for it (tests, tools).
    pub fn scan_blocking(&self, force: bool) {
        if !self.scanning.swap(true, Ordering::AcqRel) {
            self.run_scan(force);
            self.scanning.store(false, Ordering::Release);
        }
    }

    fn run_scan(&self, force: bool) {
        let started = Instant::now();
        let (folders, known, blocked) = {
            let data = self.lock();
            let mut folders: Vec<PathBuf> = standard_folders().into_iter().map(|(p, _)| p).collect();
            folders.extend(data.folders.iter().map(PathBuf::from));
            (folders, data.bundles.clone(), data.blocked.iter().map(|b| b.path.clone()).collect::<Vec<_>>())
        };
        let bundles = find_bundles(&folders);
        let present: Vec<String> = bundles.iter().map(|(p, _)| p.to_string_lossy().into_owned()).collect();
        let to_probe: Vec<(PathBuf, BundleRecord)> = bundles
            .into_iter()
            .map(|(path, _)| {
                let record = record_of(&path);
                (path, record)
            })
            .filter(|(path, record)| {
                let key = path.to_string_lossy();
                !blocked.iter().any(|b| *b == key) && (force || known.get(key.as_ref()) != Some(record))
            })
            .collect();
        self.done.store(0, Ordering::Relaxed);
        self.total.store(to_probe.len(), Ordering::Relaxed);

        // Bundles that are gone, or about to be probed again, drop their old entries first.
        {
            let mut data = self.lock();
            let probing: Vec<String> = to_probe.iter().map(|(p, _)| p.to_string_lossy().into_owned()).collect();
            data.plugins.retain(|p| present.contains(&p.path) && !probing.contains(&p.path));
            data.bundles.retain(|path, _| present.contains(path) && !probing.contains(path));
        }

        let queue = Mutex::new(to_probe.into_iter());
        std::thread::scope(|scope| {
            for _ in 0..PARALLEL_PROBES {
                scope.spawn(|| loop {
                    let next = queue.lock().unwrap_or_else(|p| p.into_inner()).next();
                    let Some((path, record)) = next else { break };
                    let result = (self.probe)(&path);
                    let key = path.to_string_lossy().into_owned();
                    let mut data = self.lock();
                    match result {
                        Ok(mut plugins) => {
                            for plugin in &mut plugins {
                                plugin.path = key.clone();
                            }
                            data.plugins.retain(|p| p.path != key);
                            data.plugins.extend(plugins);
                            data.bundles.insert(key, record);
                        }
                        Err(reason) => {
                            eprintln!("hostfx: blocked {key}: {reason}");
                            data.blocked.retain(|b| b.path != key);
                            data.blocked.push(Blocked { path: key, reason, at: now() });
                        }
                    }
                    drop(data);
                    self.done.fetch_add(1, Ordering::Relaxed);
                });
            }
        });

        let mut data = self.lock();
        data.scanned_at = Some(now());
        self.save(&data);
        eprintln!(
            "hostfx: plug-in scan found {} plugins ({} blocked; {} bundles probed) in {:.1} s",
            data.plugins.len(),
            data.blocked.len(),
            self.total.load(Ordering::Relaxed),
            started.elapsed().as_secs_f32()
        );
    }
}

/// Runs the plugin host's `scan` on one bundle, in its own process.
fn probe(path: &Path) -> Result<Vec<PluginDescription>, String> {
    let (program, prefix) = host_command().ok_or("no plugin host")?;
    let mut child = low_priority(&mut Command::new(program))
        .args(prefix)
        .arg(SCAN)
        .arg(path)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("couldn't start the plugin host: {e}"))?;
    job_object::kill_with_engine(&child);
    let stdout = child.stdout.take().expect("piped");
    let stderr = child.stderr.take().expect("piped");
    let reader = std::thread::spawn(move || read_bounded(stdout, SCAN_OUTPUT_MAX, false));
    let errors = std::thread::spawn(move || read_bounded(stderr, SCAN_LOG_KEPT, true));
    let deadline = Instant::now() + PROBE_TIMEOUT;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => std::thread::sleep(Duration::from_millis(20)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                return Err(format!("didn't answer within {} s while being scanned", PROBE_TIMEOUT.as_secs()));
            }
        }
    };
    let (output, overflow) = reader.join().unwrap_or_default();
    let (errors, _) = errors.join().unwrap_or_default();
    let errors = String::from_utf8_lossy(&errors);
    if !status.success() {
        let last = errors.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").trim().to_owned();
        return Err(format!("{} while being scanned{}", crashed(status), if last.is_empty() { String::new() } else { format!(": {last}") }));
    }
    if overflow {
        return Err(format!("printed more than {} MiB when scanned", SCAN_OUTPUT_MAX >> 20));
    }
    let parsed: ScanOutput = serde_json::from_slice(output.trim_ascii()).map_err(|e| format!("gave an unreadable answer when scanned: {e}"))?;
    Ok(parsed.plugins)
}

/// Reads `from` to its end, keeping `max` bytes of it: the first ones, or the last (`tail`). True when there was more.
fn read_bounded(mut from: impl Read, max: usize, tail: bool) -> (Vec<u8>, bool) {
    let mut kept = Vec::new();
    let mut more = false;
    let mut buffer = [0u8; 64 << 10];
    loop {
        let n = match from.read(&mut buffer) {
            Ok(0) => break,
            Ok(n) => n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(_) => break,
        };
        if kept.len() + n <= max {
            kept.extend_from_slice(&buffer[..n]);
            continue;
        }
        more = true;
        if tail {
            kept.extend_from_slice(&buffer[..n]);
            kept.drain(..kept.len() - max);
        } else {
            let room = max - kept.len();
            kept.extend_from_slice(&buffer[..room]);
        }
    }
    (kept, more)
}

fn crashed(status: std::process::ExitStatus) -> String {
    #[cfg(unix)]
    {
        use std::os::unix::process::ExitStatusExt;
        if let Some(signal) = status.signal() {
            return format!("crashed (signal {signal})");
        }
    }
    format!("failed (exit code {})", status.code().unwrap_or(-1))
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

/// When a bundle last changed (the newest of the bundle and its Contents folder) and its size: what tells a changed
/// bundle from one probed already.
fn record_of(path: &Path) -> BundleRecord {
    let time = |p: &Path| std::fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs()).unwrap_or(0);
    BundleRecord { modified: time(path).max(time(&path.join("Contents"))), size: size_of(path, 0) }
}

/// Bytes in a file, or in the files of a folder bundle (not deeper than a bundle goes).
fn size_of(path: &Path, depth: usize) -> u64 {
    let Ok(meta) = std::fs::metadata(path) else { return 0 };
    if !meta.is_dir() {
        return meta.len();
    }
    if depth > 6 {
        return 0;
    }
    std::fs::read_dir(path).map(|entries| entries.flatten().map(|e| size_of(&e.path(), depth + 1)).sum()).unwrap_or(0)
}

/// The plugin bundles (or single files) under `folders`, with their format.
pub fn find_bundles(folders: &[PathBuf]) -> Vec<(PathBuf, Format)> {
    let mut found = Vec::new();
    for folder in folders {
        walk(folder, 0, &mut found);
    }
    found.sort();
    found.dedup();
    found
}

fn walk(dir: &Path, depth: usize, found: &mut Vec<(PathBuf, Format)>) {
    let Ok(entries) = std::fs::read_dir(dir) else { return };
    for entry in entries.flatten() {
        let path = entry.path();
        let extension = path.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase());
        match extension.as_deref() {
            Some("vst3") => found.push((path, Format::Vst3)),
            Some("clap") => found.push((path, Format::Clap)),
            _ if depth < MAX_DEPTH && path.is_dir() => walk(&path, depth + 1, found),
            _ => {}
        }
    }
}

/// Where each system keeps VST3 and CLAP plugins (the formats' own specs), plus CLAP_PATH.
pub fn standard_folders() -> Vec<(PathBuf, Format)> {
    let home = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")).map(PathBuf::from);
    let mut folders = Vec::new();
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = &home {
            folders.push((home.join("Library/Audio/Plug-Ins/VST3"), Format::Vst3));
            folders.push((home.join("Library/Audio/Plug-Ins/CLAP"), Format::Clap));
        }
        folders.push((PathBuf::from("/Library/Audio/Plug-Ins/VST3"), Format::Vst3));
        folders.push((PathBuf::from("/Library/Audio/Plug-Ins/CLAP"), Format::Clap));
    }
    #[cfg(target_os = "windows")]
    {
        let _ = &home;
        if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            folders.push((local.join("Programs\\Common\\VST3"), Format::Vst3));
            folders.push((local.join("Programs\\Common\\CLAP"), Format::Clap));
        }
        if let Some(common) = std::env::var_os("CommonProgramFiles").map(PathBuf::from) {
            folders.push((common.join("VST3"), Format::Vst3));
            folders.push((common.join("CLAP"), Format::Clap));
        }
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(home) = &home {
            folders.push((home.join(".vst3"), Format::Vst3));
            folders.push((home.join(".clap"), Format::Clap));
        }
        // The formats name /usr/lib and /usr/local/lib; Fedora and Debian also have a folder for 64-bit libraries.
        for lib in ["/usr/lib", "/usr/local/lib", "/usr/lib64", "/usr/lib/x86_64-linux-gnu"] {
            folders.push((Path::new(lib).join("vst3"), Format::Vst3));
            folders.push((Path::new(lib).join("clap"), Format::Clap));
        }
    }
    if let Some(paths) = std::env::var_os("CLAP_PATH") {
        folders.extend(std::env::split_paths(&paths).map(|p| (p, Format::Clap)));
    }
    folders
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_scan_keeps_a_bounded_answer_and_the_tail_of_its_log() {
        let text: Vec<u8> = (0..200_000u32).flat_map(|i| (i % 251) as u8..=(i % 251) as u8).collect();
        let (head, more) = super::read_bounded(text.as_slice(), 1000, false);
        assert_eq!((head.as_slice(), more), (&text[..1000], true));
        let (tail, more) = super::read_bounded(text.as_slice(), 1000, true);
        assert_eq!((tail.as_slice(), more), (&text[text.len() - 1000..], true));
        assert_eq!(super::read_bounded(&b"short"[..], 1000, true), (b"short".to_vec(), false));
    }

    #[test]
    fn bundles_are_found_in_vendor_folders_but_not_inside_bundles() {
        let root = std::env::temp_dir().join(format!("catalog-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(root.join("Vendor/Verb.vst3/Contents/Resources/Nested.vst3")).unwrap();
        std::fs::create_dir_all(root.join("Delay.clap")).unwrap();
        std::fs::write(root.join("readme.txt"), "").unwrap();
        let found = find_bundles(std::slice::from_ref(&root));
        let names: Vec<String> = found.iter().map(|(p, _)| p.file_name().unwrap().to_string_lossy().into_owned()).collect();
        assert_eq!(names, vec!["Delay.clap", "Verb.vst3"]);
        assert_eq!(found[0].1, Format::Clap);
        let _ = std::fs::remove_dir_all(root);
    }

    use std::sync::atomic::AtomicUsize;

    /// Bundles probed, by path: the standard folders are searched too, and may hold real plugins.
    static PROBED: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());

    fn fake_probe(path: &Path) -> Result<Vec<PluginDescription>, String> {
        let name = path.file_stem().unwrap().to_string_lossy().into_owned();
        PROBED.lock().unwrap().push(path.to_owned());
        if name.starts_with("Crash") {
            return Err("crashed (signal 11) while being scanned".into());
        }
        Ok(vec![PluginDescription {
            format: Format::Vst3,
            uid: name.to_lowercase(),
            name,
            vendor: "Test".into(),
            version: "1".into(),
            category: "reverb".into(),
            features: vec![],
            path: String::new(),
            effect: true,
        }])
    }

    /// The bundles under `root` probed since last asked, by name.
    fn probed(root: &Path) -> Vec<String> {
        let mut probed = PROBED.lock().unwrap();
        let mut names: Vec<String> = probed.iter().filter(|p| p.starts_with(root)).map(|p| p.file_stem().unwrap().to_string_lossy().into_owned()).collect();
        probed.retain(|p| !p.starts_with(root));
        names.sort();
        names
    }

    fn names_under(catalog: &Catalog, root: &Path) -> Vec<String> {
        let mut names: Vec<String> = catalog.plugins().into_iter().filter(|p| Path::new(&p.path).starts_with(root)).map(|p| p.name).collect();
        names.sort();
        names
    }

    static RUN: AtomicUsize = AtomicUsize::new(0);

    /// The rescan probes only bundles that are new or changed (in date or size); the rest keep what was found.
    #[test]
    fn a_rescan_probes_only_new_and_changed_bundles() {
        let root = std::env::temp_dir().join(format!("catalog-rescan-{}-{}", std::process::id(), RUN.fetch_add(1, Ordering::Relaxed)));
        let _ = std::fs::remove_dir_all(&root);
        let plugins = root.join("VST3");
        std::fs::create_dir_all(plugins.join("Verb.vst3/Contents/x86_64-win")).unwrap();
        std::fs::write(plugins.join("Verb.vst3/Contents/x86_64-win/Verb.vst3"), b"verb v1").unwrap();
        std::fs::write(plugins.join("Delay.vst3"), b"delay v1").unwrap();
        std::fs::write(plugins.join("Crash.vst3"), b"crash").unwrap();
        let store = root.join("plugins.json");
        let catalog = Catalog::with_probe(Some(store.clone()), fake_probe, || true);
        catalog.set_folders(vec![plugins.to_string_lossy().into_owned()]);
        probed(&root);

        catalog.scan_blocking(false);
        assert_eq!(probed(&root), vec!["Crash", "Delay", "Verb"], "the first scan probes every bundle");
        assert_eq!(names_under(&catalog, &root), vec!["Delay", "Verb"]);
        assert!(catalog.view().blocked.iter().any(|b| b.path.ends_with("Crash.vst3")));

        // A new run of the app: the cached list, no probing for unchanged bundles (nor the blocked one).
        let catalog = Catalog::with_probe(Some(store.clone()), fake_probe, || true);
        assert_eq!(names_under(&catalog, &root), vec!["Delay", "Verb"], "the cached list, before any scan");
        catalog.scan_blocking(false);
        assert_eq!(probed(&root), Vec::<String>::new(), "nothing changed: nothing probed");

        // One bundle grows (an update keeping its date), one is added, one removed.
        let binary = plugins.join("Verb.vst3/Contents/x86_64-win/Verb.vst3");
        let modified = std::fs::metadata(&binary).unwrap().modified().unwrap();
        std::fs::write(&binary, b"verb v2, a longer build").unwrap();
        std::fs::File::options().write(true).open(&binary).unwrap().set_modified(modified).unwrap();
        std::fs::write(plugins.join("Echo.vst3"), b"echo").unwrap();
        std::fs::remove_file(plugins.join("Delay.vst3")).unwrap();
        catalog.scan_blocking(false);
        assert_eq!(probed(&root), vec!["Echo", "Verb"], "only the new and the changed bundle");
        assert_eq!(names_under(&catalog, &root), vec!["Echo", "Verb"], "the removed bundle's plugin is gone");

        catalog.scan_blocking(true);
        assert_eq!(probed(&root), vec!["Echo", "Verb"], "forced: every bundle but the blocked one");
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn blocking_and_unblocking_a_bundle_is_saved() {
        let dir = std::env::temp_dir().join(format!("catalog-store-{}", std::process::id()));
        let store = dir.join("plugins.json");
        let catalog = Catalog::load(Some(store.clone()));
        catalog.block("/x/Bad.vst3", "crashed (signal 11) while being scanned");
        assert!(Catalog::load(Some(store.clone())).is_blocked("/x/Bad.vst3"));
        catalog.unblock("/x/Bad.vst3").unwrap();
        assert!(!Catalog::load(Some(store)).is_blocked("/x/Bad.vst3"));
        assert!(catalog.unblock("/x/Bad.vst3").is_err());
        let _ = std::fs::remove_dir_all(dir);
    }
}
