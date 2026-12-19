//! WAV files for recordings: 24-bit PCM, written as they come and readable while they grow (the header's sizes are
//! brought up to date on `flush`, every second or so; `sync` also waits for the disk). Past 4 GB a file becomes RF64 in place: its header leaves room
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

    /// Cuts the file to its first `frames` frames (when it is longer), to go on from there: tracks a crash left at
    /// different lengths brought back in step.
    pub fn truncate(&mut self, frames: u64) -> std::io::Result<()> {
        self.file.flush()?;
        let frame_bytes = self.channels as u64 * BYTES_PER_SAMPLE;
        self.data_bytes = self.data_bytes.min(frames * frame_bytes);
        let file = self.file.get_mut();
        file.set_len(DATA_START + self.data_bytes)?;
        file.seek(SeekFrom::Start(DATA_START + self.data_bytes))?;
        self.sync()
    }

    /// Flushes and brings the header's sizes up to date, so the file reads as far as it was written; the system may
    /// still hold it in memory (`sync` puts it on the disk).
    pub fn flush(&mut self) -> std::io::Result<()> {
        self.file.flush()?;
        self.write_header()?;
        self.file.flush()
    }

    /// Flushes (`flush`) and waits until the disk has it: slow on a busy disk.
    pub fn sync(&mut self) -> std::io::Result<()> {
        self.flush()?;
        self.file.get_ref().sync_data()
    }

    /// A handle of its own on the file, to sync it from another thread (`Syncer`) while this one writes.
    pub fn sync_handle(&self) -> std::io::Result<File> {
        self.file.get_ref().try_clone()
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

/// How a WAV's samples are stored.
#[derive(Debug, Clone, Copy, PartialEq)]
enum Encoding {
    Int(u16),
    Float(u16),
}

/// Reads a WAV (PCM 8/16/24/32-bit or float 32/64, RIFF or RF64) as `f32` frames, from any frame on. A file still
/// being written plays as far as its data goes, whatever its header says.
pub struct WavReader {
    file: std::io::BufReader<File>,
    channels: u16,
    sample_rate: u32,
    encoding: Encoding,
    data_start: u64,
    frames: u64,
    position: u64,
    bytes: Vec<u8>,
}

impl WavReader {
    pub fn open(path: &Path) -> std::io::Result<Self> {
        let invalid =
            |why: &str| std::io::Error::new(std::io::ErrorKind::InvalidData, why.to_string());
        let mut file = File::open(path)?;
        let length = file.metadata()?.len();
        let mut riff = [0u8; 12];
        file.read_exact(&mut riff)?;
        if (&riff[0..4] != b"RIFF" && &riff[0..4] != b"RF64") || &riff[8..12] != b"WAVE" {
            return Err(invalid("not a WAV file"));
        }
        let mut ds64_data: Option<u64> = None;
        let mut format: Option<(Encoding, u16, u32)> = None;
        let mut at = 12u64;
        loop {
            let mut header = [0u8; 8];
            if file.read_exact(&mut header).is_err() {
                return Err(invalid("a WAV file with no data"));
            }
            let size = u32::from_le_bytes(header[4..8].try_into().unwrap()) as u64;
            let body = at + 8;
            match &header[0..4] {
                b"ds64" => {
                    let mut ds64 = [0u8; 16];
                    file.read_exact(&mut ds64)?;
                    ds64_data = Some(u64::from_le_bytes(ds64[8..16].try_into().unwrap()));
                }
                b"fmt " => {
                    let mut fmt = vec![0u8; size.min(40) as usize];
                    file.read_exact(&mut fmt)?;
                    if fmt.len() < 16 {
                        return Err(invalid("a WAV fmt chunk too short"));
                    }
                    let mut tag = u16::from_le_bytes([fmt[0], fmt[1]]);
                    let channels = u16::from_le_bytes([fmt[2], fmt[3]]);
                    let sample_rate = u32::from_le_bytes(fmt[4..8].try_into().unwrap());
                    let bits = u16::from_le_bytes([fmt[14], fmt[15]]);
                    // WAVE_FORMAT_EXTENSIBLE: the real tag is the subformat GUID's first two bytes.
                    if tag == 0xFFFE && fmt.len() >= 26 {
                        tag = u16::from_le_bytes([fmt[24], fmt[25]]);
                    }
                    let encoding = match (tag, bits) {
                        (1, 8 | 16 | 24 | 32) => Encoding::Int(bits),
                        (3, 32 | 64) => Encoding::Float(bits),
                        _ => {
                            return Err(invalid(&format!(
                                "a WAV encoding not read here (format {tag}, {bits} bits)"
                            )))
                        }
                    };
                    if channels == 0 || sample_rate == 0 {
                        return Err(invalid("a WAV with no channels or rate"));
                    }
                    format = Some((encoding, channels, sample_rate));
                }
                b"data" => {
                    let (encoding, channels, sample_rate) =
                        format.ok_or_else(|| invalid("a WAV with data before its fmt chunk"))?;
                    let frame_bytes = channels as u64 * sample_bytes(encoding);
                    let declared = match (size, ds64_data) {
                        (0xFFFF_FFFF, Some(data)) => data,
                        (size, _) => size,
                    };
                    let available = length.saturating_sub(body);
                    // A file still growing (or cut short) has a header behind its data: trust the file.
                    let data = if declared == 0 || declared > available {
                        available
                    } else {
                        declared
                    };
                    let mut reader = Self {
                        file: std::io::BufReader::with_capacity(1 << 16, file),
                        channels,
                        sample_rate,
                        encoding,
                        data_start: body,
                        frames: data / frame_bytes,
                        position: 0,
                        bytes: Vec::new(),
                    };
                    reader.seek(0)?;
                    return Ok(reader);
                }
                _ => {}
            }
            at = body + size + size % 2;
            file.seek(SeekFrom::Start(at))?;
        }
    }

    pub fn channels(&self) -> u16 {
        self.channels
    }

    pub fn sample_rate(&self) -> u32 {
        self.sample_rate
    }

    pub fn frames(&self) -> u64 {
        self.frames
    }

    pub fn position(&self) -> u64 {
        self.position
    }

    /// Goes to `frame` (the end at most).
    pub fn seek(&mut self, frame: u64) -> std::io::Result<()> {
        self.position = frame.min(self.frames);
        let frame_bytes = self.channels as u64 * sample_bytes(self.encoding);
        self.file.seek(SeekFrom::Start(
            self.data_start + self.position * frame_bytes,
        ))?;
        Ok(())
    }

    /// Appends up to `frames` interleaved frames to `out`; fewer (or none) at the end.
    pub fn read(&mut self, frames: usize, out: &mut Vec<f32>) -> std::io::Result<usize> {
        let frames = (frames as u64).min(self.frames - self.position) as usize;
        let width = sample_bytes(self.encoding) as usize;
        let samples = frames * self.channels as usize;
        self.bytes.resize(samples * width, 0);
        self.file.read_exact(&mut self.bytes)?;
        out.reserve(samples);
        for raw in self.bytes.chunks_exact(width) {
            out.push(match self.encoding {
                Encoding::Int(8) => (raw[0] as f32 - 128.0) / 128.0,
                Encoding::Int(16) => i16::from_le_bytes([raw[0], raw[1]]) as f32 / 32_768.0,
                Encoding::Int(24) => {
                    (i32::from_le_bytes([0, raw[0], raw[1], raw[2]]) >> 8) as f32 / 8_388_608.0
                }
                Encoding::Int(_) => {
                    i32::from_le_bytes(raw.try_into().unwrap()) as f32 / 2_147_483_648.0
                }
                Encoding::Float(32) => f32::from_le_bytes(raw.try_into().unwrap()),
                Encoding::Float(_) => f64::from_le_bytes(raw.try_into().unwrap()) as f32,
            });
        }
        self.position += frames as u64;
        Ok(frames)
    }
}

fn sample_bytes(encoding: Encoding) -> u64 {
    match encoding {
        Encoding::Int(bits) | Encoding::Float(bits) => bits as u64 / 8,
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
    fn truncate_keeps_the_first_frames_and_goes_on_from_there() {
        let path = temp("truncate");
        let mut writer = WavWriter::create(&path, 1, 48_000).unwrap();
        writer.write(&[0.5; 10]).unwrap();
        writer.truncate(4).unwrap();
        writer.truncate(8).unwrap();
        assert_eq!(writer.frames(), 4, "never longer than it was");
        writer.write(&[0.25]).unwrap();
        writer.finish().unwrap();
        let mut samples = Vec::new();
        let mut reader = WavReader::open(&path).unwrap();
        assert_eq!(reader.frames(), 5);
        reader.read(5, &mut samples).unwrap();
        assert!(
            (samples[3] - 0.5).abs() < 1e-6 && (samples[4] - 0.25).abs() < 1e-6,
            "{samples:?}"
        );
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn reads_back_what_it_wrote_from_any_frame() {
        let path = temp("read");
        let mut writer = WavWriter::create(&path, 2, 48_000).unwrap();
        writer.write(&[0.0, 0.5, -0.5, 0.25, 0.125, -1.0]).unwrap();
        writer.sync().unwrap();
        // Still open, as a recording being written: the reader trusts the file.
        writer.write(&[0.75, 0.75]).unwrap();
        writer.sync().unwrap();
        let mut reader = WavReader::open(&path).unwrap();
        assert_eq!(
            (reader.channels(), reader.sample_rate(), reader.frames()),
            (2, 48_000, 4)
        );
        reader.seek(1).unwrap();
        let mut out = Vec::new();
        assert_eq!(reader.read(10, &mut out).unwrap(), 3);
        let expected = [-0.5, 0.25, 0.125, -1.0, 0.75, 0.75];
        for (got, want) in out.iter().zip(expected) {
            assert!((got - want).abs() < 1e-6, "{got} vs {want}");
        }
        assert_eq!(reader.read(10, &mut out).unwrap(), 0);
        drop(writer);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn reads_16_bit_pcm_from_other_programs() {
        let path = temp("pcm16");
        let mut bytes = Vec::new();
        bytes.extend_from_slice(b"RIFF");
        bytes.extend_from_slice(&(36u32 + 4).to_le_bytes());
        bytes.extend_from_slice(b"WAVEfmt ");
        bytes.extend_from_slice(&16u32.to_le_bytes());
        bytes.extend_from_slice(&1u16.to_le_bytes());
        bytes.extend_from_slice(&1u16.to_le_bytes());
        bytes.extend_from_slice(&44_100u32.to_le_bytes());
        bytes.extend_from_slice(&(44_100u32 * 2).to_le_bytes());
        bytes.extend_from_slice(&2u16.to_le_bytes());
        bytes.extend_from_slice(&16u16.to_le_bytes());
        bytes.extend_from_slice(b"data");
        bytes.extend_from_slice(&4u32.to_le_bytes());
        bytes.extend_from_slice(&16_384i16.to_le_bytes());
        bytes.extend_from_slice(&(-32_768i16).to_le_bytes());
        std::fs::write(&path, bytes).unwrap();
        let mut reader = WavReader::open(&path).unwrap();
        let mut out = Vec::new();
        reader.read(2, &mut out).unwrap();
        assert_eq!(out, vec![0.5, -1.0]);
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
