use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Read, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;
use std::sync::OnceLock;

use super::log::log;

/// WebKit's master key is 16 raw bytes (`masterKeySizeInBytes`).
const KEY_LENGTH: usize = 16;
const KEY_FILE_NAME: &str = "webcrypto-master-key";

pub type MasterKey = [u8; KEY_LENGTH];

/// The app's WebCrypto master key: read from the data folder, or created
/// there on first use, readable by the user alone. `None` when it can't be
/// read or written, so WebKit falls back to the keychain.
pub fn master_key() -> Option<MasterKey> {
    static KEY: OnceLock<Option<MasterKey>> = OnceLock::new();
    *KEY.get_or_init(|| {
        load_or_create_master_key()
            .inspect_err(|error| log("error", &format!("No master key: {error}")))
            .ok()
    })
}

fn load_or_create_master_key() -> Result<MasterKey, String> {
    let dir = crate::logging::data_dir().ok_or("no data folder")?;
    let path = dir.join(KEY_FILE_NAME);
    match fs::read(&path) {
        Ok(bytes) => bytes.try_into().map_err(|bytes: Vec<u8>| {
            format!(
                "{} holds {} bytes, not {KEY_LENGTH}",
                path.display(),
                bytes.len()
            )
        }),
        Err(error) if error.kind() == ErrorKind::NotFound => create_master_key(&dir, &path),
        Err(error) => Err(format!("can't read {}: {error}", path.display())),
    }
}

/// Writes a fresh random key next to its final name, then renames it, so a
/// crash mid-write never leaves a short key behind.
fn create_master_key(dir: &Path, path: &Path) -> Result<MasterKey, String> {
    let mut key = [0u8; KEY_LENGTH];
    fs::File::open("/dev/urandom")
        .and_then(|mut random| random.read_exact(&mut key))
        .map_err(|error| format!("can't read random bytes: {error}"))?;

    let partial = path.with_extension("partial");
    fs::create_dir_all(dir)
        .and_then(|_| {
            let mut file = OpenOptions::new()
                .write(true)
                .create(true)
                .truncate(true)
                .mode(0o600)
                .open(&partial)?;
            file.write_all(&key)?;
            file.sync_all()
        })
        .and_then(|_| fs::rename(&partial, path))
        .map_err(|error| format!("can't write {}: {error}", path.display()))?;

    log(
        "info",
        &format!("Created the master key in {}", path.display()),
    );
    Ok(key)
}
