//! What a stream's callback gets each period: planar input and output, the rate and where in the stream it is.

/// The most channels a stream carries each way (a Wing's 48, a DL32's 32, with room to spare); more are left out.
pub const MAX_CHANNELS: usize = 128;

/// The most frames one block holds: bigger host callbacks are split, so a node's scratch buffers need no more.
pub const MAX_BLOCK_FRAMES: usize = 8192;

/// One period of audio. `input[c]` and `output[c]` hold `frames` samples of channel `c`; the output starts silent.
pub struct Block<'a, 'b> {
    pub input: &'a [&'b [f32]],
    pub output: &'a mut [&'b mut [f32]],
    pub frames: usize,
    pub sample_rate: u32,
    /// Frames the stream had run before this block: the clock taps and recordings line up on.
    pub position: u64,
}
