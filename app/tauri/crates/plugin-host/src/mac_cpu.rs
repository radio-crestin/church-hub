//! Which Macs a plug-in's binary is made for. This process never runs translated, so an Intel-only
//! plug-in can't load on an Apple silicon Mac: say that, and what helps, before macOS's own
//! "wouldn't load".

use std::io::Read;
use std::path::Path;

const X86_64: u32 = 0x0100_0007;
const ARM64: u32 = 0x0100_000c;
/// More architectures than this in a "fat" header: a Java class file, not a Mach-O.
const MAX_ARCHS: usize = 8;

/// Refuses an Intel-only binary on an Apple silicon Mac.
pub fn check(binary: &Path) -> Result<(), String> {
    if cfg!(all(target_os = "macos", target_arch = "aarch64")) && intel_only(binary) {
        return Err("it is made for Intel Macs only. Install its Apple silicon version, from the plug-in's maker".into());
    }
    Ok(())
}

fn intel_only(binary: &Path) -> bool {
    let archs = mach_o_archs(binary);
    archs.contains(&X86_64) && !archs.contains(&ARM64)
}

/// The CPU types in a Mach-O file's header, one or (universal) several; none for any other file.
fn mach_o_archs(binary: &Path) -> Vec<u32> {
    let mut head = Vec::new();
    let read = std::fs::File::open(binary).and_then(|file| file.take(8 + 32 * MAX_ARCHS as u64).read_to_end(&mut head));
    if read.is_err() || head.len() < 8 {
        return Vec::new();
    }
    let big = |at: usize| head.get(at..at + 4).map(|b| u32::from_be_bytes([b[0], b[1], b[2], b[3]]));
    let entry_size = match big(0) {
        Some(0xcffa_edfe) => return big(4).map(u32::swap_bytes).into_iter().collect(),
        Some(0xcafe_babe) => 20,
        Some(0xcafe_babf) => 32,
        _ => return Vec::new(),
    };
    match big(4) {
        Some(count) if count as usize <= MAX_ARCHS => (0..count as usize).filter_map(|i| big(8 + i * entry_size)).collect(),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn intel_only_with(name: &str, bytes: &[u8]) -> bool {
        let file = std::env::temp_dir().join(format!("mac-cpu-test-{}-{name}", std::process::id()));
        std::fs::write(&file, bytes).unwrap();
        let result = intel_only(&file);
        std::fs::remove_file(&file).unwrap();
        result
    }

    fn thin(cpu: u32) -> Vec<u8> {
        [0xfeed_facf_u32, cpu, 0, 0].iter().flat_map(|word| word.to_le_bytes()).collect()
    }

    fn universal(cpus: &[u32]) -> Vec<u8> {
        let entries = cpus.iter().flat_map(|cpu| [*cpu, 0, 0, 0, 0]);
        [0xcafe_babe_u32, cpus.len() as u32].into_iter().chain(entries).flat_map(u32::to_be_bytes).collect()
    }

    #[test]
    fn only_a_plug_in_without_apple_silicon_code_is_intel_only() {
        assert!(intel_only_with("intel", &thin(X86_64)));
        assert!(intel_only_with("intel-universal", &universal(&[7, X86_64])));
        assert!(!intel_only_with("apple", &thin(ARM64)));
        assert!(!intel_only_with("universal", &universal(&[X86_64, ARM64])));
        assert!(!intel_only_with("elf", b"\x7fELF\x02\x01\x01\x00\x00\x00"));
        assert!(!intel_only_with("empty", b""));
        assert!(!intel_only(Path::new("/no/such/file")));
    }
}
