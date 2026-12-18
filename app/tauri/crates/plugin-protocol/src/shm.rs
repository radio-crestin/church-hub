//! The shared audio block between the engine and a plugin host process: a memory-mapped file
//! laid out as `ShmHeader` and the input and output samples (see protocol::ShmHeader).

use crate::protocol::{ShmHeader, NOT_COUNTED, SHM_CAPACITY, SHM_MAGIC, SHM_VERSION};
use memmap2::MmapMut;
use std::fs::OpenOptions;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};

pub struct Shm {
    // Kept for the mapping's lifetime; reached through `base`.
    _map: MmapMut,
    base: *mut u8,
    channels: usize,
    path: PathBuf,
    owner: bool,
}

// The header is atomics, and who may touch the samples is decided by the request/done protocol.
unsafe impl Send for Shm {}
unsafe impl Sync for Shm {}

static NEXT: AtomicU32 = AtomicU32::new(1);

impl Shm {
    /// A new block for `channels`, in a file only this user can read: the engine's side.
    pub fn create(channels: usize) -> io::Result<Self> {
        let dir = crate::scratch_dir()?;
        let path = dir.join(format!("{}-{}.shm", std::process::id(), NEXT.fetch_add(1, Ordering::Relaxed)));
        let mut options = OpenOptions::new();
        // A new file only (O_EXCL): never one planted under the name, nor a link's target.
        options.read(true).write(true).create_new(true);
        #[cfg(unix)]
        std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
        no_follow(&mut options);
        let file = options.open(&path)?;
        file.set_len(ShmHeader::size(channels as u32) as u64)?;
        let mut map = unsafe { MmapMut::map_mut(&file)? };
        let base = map.as_mut_ptr();
        let shm = Self { _map: map, base, channels, path, owner: true };
        let header = base as *mut ShmHeader;
        unsafe {
            header.write(ShmHeader {
                magic: SHM_MAGIC,
                version: SHM_VERSION,
                channels: channels as u32,
                capacity: SHM_CAPACITY,
                request: AtomicU32::new(0),
                done: AtomicU32::new(0),
                frames: AtomicU32::new(0),
                prepared: AtomicU32::new(0),
                process_ns: AtomicU32::new(0),
                latency: AtomicU32::new(0),
                allocations: AtomicU64::new(NOT_COUNTED),
            });
        }
        Ok(shm)
    }

    /// The engine's block, from the plugin host's side.
    pub fn open(path: &Path) -> io::Result<Self> {
        let mut options = OpenOptions::new();
        options.read(true).write(true);
        no_follow(&mut options);
        let file = options.open(path)?;
        let mut map = unsafe { MmapMut::map_mut(&file)? };
        if map.len() < std::mem::size_of::<ShmHeader>() {
            return Err(io::Error::other("shared audio block too small"));
        }
        let base = map.as_mut_ptr();
        let header = unsafe { &*(base as *const ShmHeader) };
        if header.magic != SHM_MAGIC || header.version != SHM_VERSION || header.capacity != SHM_CAPACITY {
            return Err(io::Error::other("shared audio block from another version"));
        }
        let channels = header.channels as usize;
        if map.len() < ShmHeader::size(channels as u32) {
            return Err(io::Error::other("shared audio block too small"));
        }
        Ok(Self { _map: map, base, channels, path: path.to_owned(), owner: false })
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn channels(&self) -> usize {
        self.channels
    }

    pub fn header(&self) -> &ShmHeader {
        unsafe { &*(self.base as *const ShmHeader) }
    }

    fn run(&self, index: usize) -> *mut f32 {
        let start = std::mem::size_of::<ShmHeader>() + index * SHM_CAPACITY as usize * std::mem::size_of::<f32>();
        unsafe { self.base.add(start) as *mut f32 }
    }

    /// Input channel `c` (engine → host), all `SHM_CAPACITY` frames.
    ///
    /// # Safety
    /// Only the side whose turn it is (request/done) may hold it.
    #[allow(clippy::mut_from_ref)]
    pub unsafe fn input(&self, c: usize) -> &mut [f32] {
        assert!(c < self.channels);
        std::slice::from_raw_parts_mut(self.run(c), SHM_CAPACITY as usize)
    }

    /// Output channel `c` (host → engine).
    ///
    /// # Safety
    /// As `input`.
    #[allow(clippy::mut_from_ref)]
    pub unsafe fn output(&self, c: usize) -> &mut [f32] {
        assert!(c < self.channels);
        std::slice::from_raw_parts_mut(self.run(self.channels + c), SHM_CAPACITY as usize)
    }
}

/// Opens the file itself, never what a link in its place points to (unix: O_NOFOLLOW; Windows has no such links
/// in the user's own temporary folder).
fn no_follow(options: &mut OpenOptions) {
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::custom_flags(options, libc::O_NOFOLLOW);
    #[cfg(windows)]
    let _ = options;
}

impl Drop for Shm {
    fn drop(&mut self) {
        if self.owner {
            let _ = std::fs::remove_file(&self.path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_sides_see_the_same_header_and_samples() {
        let engine = Shm::create(2).unwrap();
        let host = Shm::open(engine.path()).unwrap();
        assert_eq!(host.channels(), 2);
        unsafe { engine.input(1)[5] = 0.25 };
        assert_eq!(unsafe { host.input(1)[5] }, 0.25);
        host.header().done.store(9, Ordering::Release);
        assert_eq!(engine.header().done.load(Ordering::Acquire), 9);
        let path = engine.path().to_owned();
        drop(host);
        drop(engine);
        assert!(!path.exists(), "the engine's side removes the file");
    }

    #[cfg(unix)]
    #[test]
    fn a_link_in_the_blocks_place_is_never_opened() {
        let engine = Shm::create(1).unwrap();
        let link = engine.path().with_extension("link");
        std::os::unix::fs::symlink(engine.path(), &link).unwrap();
        let opened = Shm::open(&link);
        let _ = std::fs::remove_file(&link);
        assert!(opened.is_err());
    }
}
