//! Preallocated planar buffers, and the conversions between them and the interleaved samples sound cards use.

use cpal::{FromSample, Sample, SizedSample};

/// `channels` buffers of `max_frames` samples each, in one allocation made when the stream opens.
pub(crate) struct Planar {
    data: Box<[f32]>,
    pub channels: usize,
    pub max_frames: usize,
}

impl Planar {
    pub fn new(channels: usize, max_frames: usize) -> Self {
        let channels = channels.min(crate::MAX_CHANNELS);
        Self {
            data: vec![0.0; channels * max_frames].into_boxed_slice(),
            channels,
            max_frames,
        }
    }

    pub fn channel(&self, c: usize, frames: usize) -> &[f32] {
        &self.data[c * self.max_frames..][..frames]
    }

    pub fn channel_mut(&mut self, c: usize, frames: usize) -> &mut [f32] {
        &mut self.data[c * self.max_frames..][..frames]
    }

    pub fn chunks_mut(&mut self) -> std::slice::ChunksMut<'_, f32> {
        self.data.chunks_mut(self.max_frames.max(1))
    }

    pub fn clear(&mut self, frames: usize) {
        for c in 0..self.channels {
            self.data[c * self.max_frames..][..frames].fill(0.0);
        }
    }

    /// Fills `frames` from interleaved `data` that has `stride` channels (the extra ones beyond MAX_CHANNELS are
    /// dropped).
    pub fn deinterleave<T: SizedSample>(&mut self, data: &[T], stride: usize, frames: usize)
    where
        f32: FromSample<T>,
    {
        for c in 0..self.channels {
            let channel = &mut self.data[c * self.max_frames..][..frames];
            for (f, sample) in channel.iter_mut().enumerate() {
                *sample = f32::from_sample(data[f * stride + c]);
            }
        }
    }

    /// Writes `frames` to interleaved `data` with `stride` channels; channels it has none for get silence.
    pub fn interleave<T: SizedSample + FromSample<f32>>(
        &self,
        data: &mut [T],
        stride: usize,
        frames: usize,
    ) {
        for f in 0..frames {
            let frame = &mut data[f * stride..][..stride];
            for (c, out) in frame.iter_mut().enumerate() {
                *out = if c < self.channels {
                    T::from_sample(self.data[c * self.max_frames + f])
                } else {
                    T::EQUILIBRIUM
                };
            }
        }
    }
}
