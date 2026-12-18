//! WAV files for recordings: 24-bit PCM, written as they come and readable while they grow (the header's sizes are
//! brought up to date on `sync`, every second or so). Past 4 GB a file becomes RF64 in place: its header leaves room
//! for that from the start (a JUNK chunk where RF64's ds64 goes). A file reopened with `append` continues where its
//! data ends, even when its header is behind (the process stopped before the last `sync`).
//!
//! The layout, fixed: RIFF/RF64 (12) · JUNK/ds64 (36) · fmt (24) · data header (8) · samples from byte 80.

use std::fs::{File, OpenOptions};
use std::io::{BufWriter, Read, Seek, SeekFrom, Write};
use std::path::Path;

const DATA_START: u64 = 80;
const BITS: u16 = 24;
const BYTES_PER_SAMPLE: u64 = 3;

pub struct WavWriter {
    file: BufWriter<File>,
    channels: u16,
    sample_rate: u32,
    data_bytes: u64,
}

impl WavWriter {
    /// A new file (any old one is replaced).
    pub fn create(path: &Path, channels: u16, sample_rate: u32) -> std::io::Result<Self> {
        let file = File::create(path)?;
        let mut writer = Self {
            file: BufWriter::with_capacity(1 << 16, file),
            channels: channels.max(1),
            sample_rate,
            data_bytes: 0,
        };
        writer.write_header()?;
        Ok(writer)
    }

    /// An existing file written by `create`, to continue it (a paused recording resumed).
    pub fn append(path: &Path) -> std::io::Result<Self> {
        let mut file = OpenOptions::new().read(true).write(true).open(path)?;
        let mut header = [0u8; DATA_START as usize];
        file.read_exact(&mut header)?;
        let riff = &header[0..4];
        if (riff != b"RIFF" && riff != b"RF64")
            || &header[48..52] != b"fmt "
            || &header[72..76] != b"data"
        {
            return Err(std::io::Error::new(
                std::io::ErrorKind::InvalidData,
                "not a recording's WAV file",
            ));
        }
        let channels = u16::from_le_bytes([header[58], header[59]]).max(1);
        let sample_rate = u32::from_le_bytes([header[60], header[61], header[62], header[63]]);
        let frame_bytes = channels as u64 * BYTES_PER_SAMPLE;
        let length = file.metadata()?.len().saturating_sub(DATA_START);
        let data_bytes = length - length % frame_bytes;
        file.set_len(DATA_START + data_bytes)?;
        file.seek(SeekFrom::Start(DATA_START + data_bytes))?;
        let mut writer = Self {
            file: BufWriter::with_capacity(1 << 16, file),
            channels,
            sample_rate,
            data_bytes,
        };
        writer.sync()?;
        Ok(writer)
    }

    pub fn channels(&self) -> u16 {
        self.channels
    }

    pub fn sample_rate(&self) -> u32 {
        self.sample_rate
    }

    /// Frames written so far.
    pub fn frames(&self) -> u64 {
        self.data_bytes / (self.channels as u64 * BYTES_PER_SAMPLE)
    }

    /// Writes interleaved samples (whole frames), clipped to full scale.
    pub fn write(&mut self, samples: &[f32]) -> std::io::Result<()> {
        let mut bytes = [0u8; 3 * 1024];
        for chunk in samples.chunks(1024) {
            for (i, sample) in chunk.iter().enumerate() {
                let value = (sample.clamp(-1.0, 1.0) * 8_388_607.0).round() as i32;
                bytes[i * 3..i * 3 + 3].copy_from_slice(&value.to_le_bytes()[..3]);
            }
            self.file.write_all(&bytes[..chunk.len() * 3])?;
        }
        self.data_bytes += samples.len() as u64 * BYTES_PER_SAMPLE;
        Ok(())
    }

    /// Flushes and brings the header's sizes up to date, so the file plays as far as it was written.
    pub fn sync(&mut self) -> std::io::Result<()> {
        self.file.flush()?;
        self.write_header()?;
        self.file.flush()?;
        self.file.get_ref().sync_data()
    }

    /// Syncs and closes.
    pub fn finish(mut self) -> std::io::Result<()> {
        self.sync()
    }

    fn write_header(&mut self) -> std::io::Result<()> {
        let riff_size = DATA_START - 8 + self.data_bytes;
        let rf64 = riff_size > u32::MAX as u64;
        let frame_bytes = self.channels as u32 * BYTES_PER_SAMPLE as u32;
        let mut h = Vec::with_capacity(DATA_START as usize);
        h.extend_from_slice(if rf64 { b"RF64" } else { b"RIFF" });
        h.extend_from_slice(&(if rf64 { u32::MAX } else { riff_size as u32 }).to_le_bytes());
        h.extend_from_slice(b"WAVE");
        h.extend_from_slice(if rf64 { b"ds64" } else { b"JUNK" });
        h.extend_from_slice(&28u32.to_le_bytes());
        if rf64 {
            h.extend_from_slice(&riff_size.to_le_bytes());
            h.extend_from_slice(&self.data_bytes.to_le_bytes());
            h.extend_from_slice(&self.frames().to_le_bytes());
            h.extend_from_slice(&0u32.to_le_bytes());
        } else {
            h.extend_from_slice(&[0u8; 28]);
        }
        h.extend_from_slice(b"fmt ");
        h.extend_from_slice(&16u32.to_le_bytes());
        h.extend_from_slice(&1u16.to_le_bytes());
        h.extend_from_slice(&self.channels.to_le_bytes());
        h.extend_from_slice(&self.sample_rate.to_le_bytes());
        h.extend_from_slice(&(self.sample_rate * frame_bytes).to_le_bytes());
        h.extend_from_slice(&(frame_bytes as u16).to_le_bytes());
        h.extend_from_slice(&BITS.to_le_bytes());
        h.extend_from_slice(b"data");
        h.extend_from_slice(
            &(if rf64 {
                u32::MAX
            } else {
                self.data_bytes as u32
            })
            .to_le_bytes(),
        );
        let file = self.file.get_mut();
        let end = file.stream_position()?;
        file.seek(SeekFrom::Start(0))?;
        file.write_all(&h)?;
        file.seek(SeekFrom::Start(end.max(DATA_START)))?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("audio-io-wav-{}-{name}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        dir.join("track.wav")
    }

    #[test]
    fn writes_a_wav_that_reopens_and_continues() {
        let path = temp("append");
        let mut writer = WavWriter::create(&path, 1, 48_000).unwrap();
        writer.write(&[0.0, 0.5, -0.5, 1.5]).unwrap();
        writer.finish().unwrap();
        let mut writer = WavWriter::append(&path).unwrap();
        assert_eq!((writer.frames(), writer.sample_rate()), (4, 48_000));
        writer.write(&[0.25]).unwrap();
        writer.finish().unwrap();
        let bytes = std::fs::read(&path).unwrap();
        assert_eq!(bytes.len(), 80 + 15);
        assert_eq!(&bytes[0..4], b"RIFF");
        assert_eq!(u32::from_le_bytes(bytes[76..80].try_into().unwrap()), 15);
        assert_eq!(u32::from_le_bytes(bytes[4..8].try_into().unwrap()), 72 + 15);
        // 1.5 clips to full scale; 0.5 is half of it.
        assert_eq!(&bytes[89..92], &[0xff, 0xff, 0x7f]);
        assert_eq!(&bytes[83..86], &[0x00, 0x00, 0x40]);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_header_behind_its_data_is_caught_up_on_append() {
        let path = temp("crash");
        let mut writer = WavWriter::create(&path, 2, 44_100).unwrap();
        writer.sync().unwrap();
        writer.write(&[0.1; 10]).unwrap();
        // Dropped without finish: the BufWriter flushes the samples, the header still says 0 bytes; plus half a frame.
        drop(writer);
        OpenOptions::new()
            .append(true)
            .open(&path)
            .unwrap()
            .write_all(&[1, 2, 3])
            .unwrap();
        let writer = WavWriter::append(&path).unwrap();
        assert_eq!((writer.frames(), writer.channels()), (5, 2));
        drop(writer);
        let bytes = std::fs::read(&path).unwrap();
        assert_eq!(bytes.len(), 80 + 30);
        assert_eq!(u32::from_le_bytes(bytes[76..80].try_into().unwrap()), 30);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn a_file_past_4_gb_says_rf64() {
        let path = temp("rf64");
        let mut writer = WavWriter::create(&path, 1, 48_000).unwrap();
        writer.data_bytes = 5 << 30;
        writer.write_header().unwrap();
        writer.file.flush().unwrap();
        let bytes = std::fs::read(&path).unwrap();
        assert_eq!(&bytes[0..4], b"RF64");
        assert_eq!(&bytes[12..16], b"ds64");
        assert_eq!(
            u64::from_le_bytes(bytes[28..36].try_into().unwrap()),
            5 << 30
        );
        assert_eq!(
            u32::from_le_bytes(bytes[76..80].try_into().unwrap()),
            u32::MAX
        );
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }
}
