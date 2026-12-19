//! A mono WAV written in one go: 16-bit PCM, or 32-bit float (what a gain above full scale keeps).

use serde::Deserialize;
use std::fs::File;
use std::io::{BufWriter, Write};

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Pcm16,
    Float32,
}

pub fn write_wav(
    path: &str,
    samples: &[f32],
    sample_rate: u32,
    format: Format,
) -> std::io::Result<()> {
    let (tag, width) = match format {
        Format::Pcm16 => (1u16, 2u32),
        Format::Float32 => (3u16, 4u32),
    };
    let data = samples.len() as u64 * width as u64;
    let data = u32::try_from(data).map_err(|_| std::io::Error::other("over 4 GB"))?;
    let mut file = BufWriter::new(File::create(path)?);
    file.write_all(b"RIFF")?;
    file.write_all(&(36 + data).to_le_bytes())?;
    file.write_all(b"WAVEfmt ")?;
    file.write_all(&16u32.to_le_bytes())?;
    file.write_all(&tag.to_le_bytes())?;
    file.write_all(&1u16.to_le_bytes())?;
    file.write_all(&sample_rate.to_le_bytes())?;
    file.write_all(&(sample_rate * width).to_le_bytes())?;
    file.write_all(&(width as u16).to_le_bytes())?;
    file.write_all(&(width as u16 * 8).to_le_bytes())?;
    file.write_all(b"data")?;
    file.write_all(&data.to_le_bytes())?;
    for &sample in samples {
        match format {
            Format::Pcm16 => {
                let value = (sample.clamp(-1.0, 1.0) * 32_767.0).round() as i16;
                file.write_all(&value.to_le_bytes())?;
            }
            Format::Float32 => file.write_all(&sample.to_le_bytes())?,
        }
    }
    file.flush()
}
