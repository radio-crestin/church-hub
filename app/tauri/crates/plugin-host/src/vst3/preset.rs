//! The .vstpreset file format (VST 3 SDK, "VST 3 Preset Format"): a plugin's state as DAWs save
//! it, so the same bytes are a slot's saved state and a preset file.
//!
//! Header: "VST3", version (i32), the class id (32 ASCII hex digits), the chunk list's offset (i64).
//! Then the chunks' data, then the list: "List", count (i32), and per chunk its id (4 bytes),
//! offset (i64) and size (i64). Chunks: "Comp" the component's state, "Cont" the controller's.

const HEADER: usize = 4 + 4 + 32 + 8;

pub struct Preset {
    pub class_id: String,
    pub component: Vec<u8>,
    pub controller: Option<Vec<u8>>,
}

pub fn write(class_id: &str, component: &[u8], controller: &[u8]) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(HEADER + component.len() + controller.len() + 64);
    bytes.extend_from_slice(b"VST3");
    bytes.extend_from_slice(&1i32.to_le_bytes());
    let mut id = class_id.as_bytes().to_vec();
    id.resize(32, b'0');
    bytes.extend_from_slice(&id);
    bytes.extend_from_slice(&0i64.to_le_bytes()); // the list's offset, filled in below
    let mut chunks = Vec::new();
    for (name, data) in [(b"Comp", component), (b"Cont", controller)] {
        chunks.push((name, bytes.len() as i64, data.len() as i64));
        bytes.extend_from_slice(data);
    }
    let list = bytes.len() as i64;
    bytes[HEADER - 8..HEADER].copy_from_slice(&list.to_le_bytes());
    bytes.extend_from_slice(b"List");
    bytes.extend_from_slice(&(chunks.len() as i32).to_le_bytes());
    for (name, offset, size) in chunks {
        bytes.extend_from_slice(name);
        bytes.extend_from_slice(&offset.to_le_bytes());
        bytes.extend_from_slice(&size.to_le_bytes());
    }
    bytes
}

pub fn read(bytes: &[u8]) -> Result<Preset, String> {
    let bad = || "not a .vstpreset".to_string();
    if bytes.len() < HEADER || &bytes[..4] != b"VST3" {
        return Err(bad());
    }
    let class_id = String::from_utf8_lossy(&bytes[8..40]).into_owned();
    let list = i64::from_le_bytes(bytes[40..48].try_into().map_err(|_| bad())?) as usize;
    let entry = |at: usize| -> Option<(&[u8], usize, usize)> {
        let id = bytes.get(at..at + 4)?;
        let offset = i64::from_le_bytes(bytes.get(at + 4..at + 12)?.try_into().ok()?) as usize;
        let size = i64::from_le_bytes(bytes.get(at + 12..at + 20)?.try_into().ok()?) as usize;
        Some((id, offset, size))
    };
    if bytes.get(list..list + 4) != Some(b"List") {
        return Err(bad());
    }
    let count = i32::from_le_bytes(bytes.get(list + 4..list + 8).ok_or_else(bad)?.try_into().map_err(|_| bad())?).max(0) as usize;
    let (mut component, mut controller) = (None, None);
    for i in 0..count {
        let (id, offset, size) = entry(list + 8 + i * 20).ok_or_else(bad)?;
        let data = bytes.get(offset..offset + size).ok_or_else(bad)?.to_vec();
        match id {
            b"Comp" => component = Some(data),
            b"Cont" => controller = Some(data),
            _ => {}
        }
    }
    Ok(Preset { class_id, component: component.ok_or("the preset has no component state")?, controller })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_preset_reads_back_what_was_written() {
        let bytes = write("0123456789ABCDEF0123456789ABCDEF", b"component", b"ctl");
        let preset = read(&bytes).unwrap();
        assert_eq!(preset.class_id, "0123456789ABCDEF0123456789ABCDEF");
        assert_eq!(preset.component, b"component");
        assert_eq!(preset.controller.as_deref(), Some(&b"ctl"[..]));
        assert!(read(b"nope").is_err());
    }
}
