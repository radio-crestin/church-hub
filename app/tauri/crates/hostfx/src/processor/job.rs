//! A play-and-record job on the audio thread: plays `signal` on `output` (None: record only) while recording
//! `inputs` from the same sample. The latency ping is the 0.5 s case of it. Every buffer is allocated by the
//! caller, off the audio thread.

pub struct PingJob {
    /// Output channel the signal goes to, 0-based. None: nothing is played (a plain capture).
    pub output: Option<usize>,
    /// Input channels recorded, 0-based; `capture` holds them interleaved in this order.
    pub inputs: Box<[usize]>,
    pub signal: Box<[f32]>,
    /// frames * inputs.len() samples, interleaved.
    pub capture: Box<[f32]>,
    /// Frames recorded so far.
    pub position: usize,
    /// Every other output stays silent while it runs: Host FX returns and passthrough would colour a
    /// measurement, and on a loopback they would feed back. False for a plain capture, which plays nothing.
    pub silence_others: bool,
}

impl PingJob {
    /// Frames the job records in all.
    pub fn frames(&self) -> usize {
        self.capture.len() / self.inputs.len().max(1)
    }
}
