//! A recording's tracks read block by block into one interleaved input, one column per track (a multichannel
//! file gives its channels' average), each with its trim.

use audio_io::WavReader;
use std::path::PathBuf;

pub struct Tracks {
    readers: Vec<WavReader>,
    trims: Vec<f32>,
    raw: Vec<f32>,
    pub rate: u32,
    /// The longest track's length, in frames.
    pub frames: u64,
}

impl Tracks {
    pub fn open(paths: &[PathBuf], trims_db: &[f32]) -> Result<Self, String> {
        let mut readers = Vec::with_capacity(paths.len());
        let mut rate = 0;
        for path in paths {
            let reader = WavReader::open(path).map_err(|e| format!("{}: {e}", path.display()))?;
            if rate == 0 {
                rate = reader.sample_rate();
            } else if reader.sample_rate() != rate {
                return Err(format!(
                    "{}: {} Hz, the others {rate} Hz",
                    path.display(),
                    reader.sample_rate()
                ));
            }
            readers.push(reader);
        }
        let frames = readers.iter().map(WavReader::frames).max().unwrap_or(0);
        let trims = (0..readers.len())
            .map(|t| 10f32.powf(trims_db.get(t).copied().unwrap_or(0.0) / 20.0))
            .collect();
        Ok(Self {
            readers,
            trims,
            raw: Vec::new(),
            rate,
            frames,
        })
    }

    pub fn seek(&mut self, frame: u64) -> Result<(), String> {
        for reader in &mut self.readers {
            reader.seek(frame).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    /// Fills the first `frames` rows of `input` (`stride` columns, tracks first, the rest silent).
    pub fn read(&mut self, frames: usize, input: &mut [f32], stride: usize) -> Result<(), String> {
        input[..frames * stride].fill(0.0);
        for (t, reader) in self.readers.iter_mut().enumerate() {
            let channels = reader.channels().max(1) as usize;
            self.raw.clear();
            reader
                .read(frames, &mut self.raw)
                .map_err(|e| e.to_string())?;
            let gain = self.trims[t] / channels as f32;
            for (i, frame) in self.raw.chunks_exact(channels).enumerate() {
                input[i * stride + t] = frame.iter().sum::<f32>() * gain;
            }
        }
        Ok(())
    }
}
