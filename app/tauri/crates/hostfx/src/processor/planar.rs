//! Channels as one contiguous run each: the processor's copy of a block, cut to its own block size.

pub struct Planar {
    pub data: Box<[f32]>,
    pub stride: usize,
}

impl Planar {
    pub fn new(channels: usize, stride: usize) -> Self {
        Self { data: vec![0.0; channels.max(1) * stride].into_boxed_slice(), stride }
    }

    #[inline]
    pub fn channel(&self, c: usize, frames: usize) -> &[f32] {
        &self.data[c * self.stride..c * self.stride + frames]
    }

    #[inline]
    pub fn channel_mut(&mut self, c: usize, frames: usize) -> &mut [f32] {
        &mut self.data[c * self.stride..c * self.stride + frames]
    }
}
