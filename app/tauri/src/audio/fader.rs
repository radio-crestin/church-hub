//! A source whose loudness moves softly: the volume glides to where it is set,
//! and the music fades in and out around a pause, a stop and a new track, so
//! nothing the operator presses is heard as a click or a step.

use std::sync::atomic::{AtomicBool, AtomicU32, AtomicU8, Ordering};
use std::sync::Arc;
use std::time::Duration;

use rodio::source::SeekError;
use rodio::{ChannelCount, Sample, SampleRate, Source};

/// How fast the volume follows the slider: it is there after about four of these.
const GLIDE: Duration = Duration::from_millis(30);
/// Closer than this the volume has arrived (-80 dB).
const ARRIVED: f32 = 1e-4;

const FADE_IN: u8 = 0;
const FADE_OUT: u8 = 1;
const FADE_OUT_AND_END: u8 = 2;

/// Tells a playing `Fader` what to do, from the audio thread.
pub struct FaderControl {
    /// An f32's bits, 0 to 1.
    volume: AtomicU32,
    fade: AtomicU8,
    /// An f32's bits: a whole fade, from silence to full or back.
    fade_seconds: AtomicU32,
    faded_out: AtomicBool,
}

impl FaderControl {
    pub fn new(volume: f32) -> Arc<Self> {
        Arc::new(Self {
            volume: AtomicU32::new(volume.to_bits()),
            fade: AtomicU8::new(FADE_IN),
            fade_seconds: AtomicU32::new(0f32.to_bits()),
            faded_out: AtomicBool::new(false),
        })
    }

    pub fn set_volume(&self, volume: f32) {
        self.volume.store(volume.to_bits(), Ordering::Relaxed);
    }

    /// Brings the music back from wherever a fade out has got to.
    pub fn fade_in(&self, over: Duration) {
        self.start(FADE_IN, over);
    }

    /// Fades to silence and plays on in it: `has_faded_out` says when.
    pub fn fade_out(&self, over: Duration) {
        self.start(FADE_OUT, over);
    }

    /// Fades to silence, where the source ends.
    pub fn fade_out_and_end(&self, over: Duration) {
        self.start(FADE_OUT_AND_END, over);
    }

    pub fn has_faded_out(&self) -> bool {
        self.faded_out.load(Ordering::Acquire)
    }

    fn start(&self, fade: u8, over: Duration) {
        self.faded_out.store(false, Ordering::Release);
        self.fade_seconds
            .store(over.as_secs_f32().to_bits(), Ordering::Relaxed);
        self.fade.store(fade, Ordering::Release);
    }
}

pub struct Fader<S> {
    inner: S,
    control: Arc<FaderControl>,
    volume: f32,
    /// Where the fade is: 0 silent, 1 full.
    presence: f32,
    /// Of the frame being played, on every channel.
    gain: f32,
    /// Channel of the next sample within its frame.
    channel: usize,
}

impl<S: Source> Fader<S> {
    pub fn new(inner: S, control: Arc<FaderControl>) -> Self {
        let volume = f32::from_bits(control.volume.load(Ordering::Relaxed));
        Self {
            inner,
            control,
            volume,
            presence: 1.0,
            gain: volume,
            channel: 0,
        }
    }

    /// Moves the volume and the fade on by one frame. False when it has ended.
    fn next_frame(&mut self) -> bool {
        let frame_seconds = 1.0 / self.inner.sample_rate() as f32;

        let target = f32::from_bits(self.control.volume.load(Ordering::Relaxed));
        let left = target - self.volume;
        self.volume = if left.abs() < ARRIVED {
            target
        } else {
            self.volume + left * (frame_seconds / GLIDE.as_secs_f32()).min(1.0)
        };

        let fade = self.control.fade.load(Ordering::Acquire);
        let whole = f32::from_bits(self.control.fade_seconds.load(Ordering::Relaxed));
        let step = if whole > 0.0 { frame_seconds / whole } else { 1.0 };
        if fade == FADE_IN {
            self.presence = (self.presence + step).min(1.0);
        } else {
            self.presence = (self.presence - step).max(0.0);
            if self.presence == 0.0 {
                self.control.faded_out.store(true, Ordering::Release);
                if fade == FADE_OUT_AND_END {
                    return false;
                }
            }
        }

        // Squared, a fade sounds even: a straight one seems to do nothing and
        // then drop away at its end.
        self.gain = self.volume * self.presence * self.presence;
        true
    }
}

impl<S: Source> Iterator for Fader<S> {
    type Item = Sample;

    fn next(&mut self) -> Option<Sample> {
        if self.channel == 0 && !self.next_frame() {
            return None;
        }
        let sample = self.inner.next()? * self.gain;
        self.channel = (self.channel + 1) % self.inner.channels() as usize;
        Some(sample)
    }
}

impl<S: Source> Source for Fader<S> {
    fn current_span_len(&self) -> Option<usize> {
        self.inner.current_span_len()
    }

    fn channels(&self) -> ChannelCount {
        self.inner.channels()
    }

    fn sample_rate(&self) -> SampleRate {
        self.inner.sample_rate()
    }

    fn total_duration(&self) -> Option<Duration> {
        self.inner.total_duration()
    }

    fn try_seek(&mut self, pos: Duration) -> Result<(), SeekError> {
        self.inner.try_seek(pos)
    }
}

/// Guards what no e2e reaches: the samples the desktop app plays as the volume
/// moves and the music fades.
#[cfg(test)]
mod tests {
    use rodio::buffer::SamplesBuffer;

    use super::*;

    const RATE: u32 = 48_000;
    const CHANNELS: usize = 2;
    /// The largest change from one frame to the next that no one hears.
    const NO_CLICK: f32 = 0.002;

    /// Ten seconds at full level, so each sample is the gain itself.
    fn playing(volume: f32) -> (Arc<FaderControl>, Fader<SamplesBuffer>) {
        let control = FaderControl::new(volume);
        let sound = vec![1.0; RATE as usize * CHANNELS * 10];
        let source = SamplesBuffer::new(CHANNELS as u16, RATE, sound);
        (control.clone(), Fader::new(source, control))
    }

    /// The gain of each frame, the same on both channels.
    fn play(source: &mut Fader<SamplesBuffer>, duration: Duration) -> Vec<f32> {
        let samples = (duration.as_secs_f32() * RATE as f32) as usize * CHANNELS;
        let played: Vec<f32> = source.by_ref().take(samples).collect();
        played
            .chunks(CHANNELS)
            .map(|frame| {
                assert_eq!(frame[0], frame[1], "the channels differ");
                frame[0]
            })
            .collect()
    }

    fn assert_soft(gains: &[f32]) {
        let step = gains
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).abs())
            .fold(0.0, f32::max);
        assert!(step < NO_CLICK, "the level steps by {step}");
    }

    fn ms(millis: u64) -> Duration {
        Duration::from_millis(millis)
    }

    #[test]
    fn a_track_starts_at_its_volume() {
        let (_, mut source) = playing(0.4);
        assert!(play(&mut source, ms(50)).iter().all(|gain| *gain == 0.4));
    }

    #[test]
    fn the_volume_glides_to_where_it_is_set() {
        let (control, mut source) = playing(1.0);
        let mut gains = play(&mut source, ms(20));
        control.set_volume(0.0);
        gains.extend(play(&mut source, ms(60)));
        control.set_volume(0.7);
        gains.extend(play(&mut source, ms(500)));
        assert_soft(&gains);
        assert_eq!(*gains.last().unwrap(), 0.7);
    }

    #[test]
    fn a_stop_fades_over_its_whole_time_and_then_ends() {
        let (control, mut source) = playing(0.8);
        let mut gains = play(&mut source, ms(20));
        control.fade_out_and_end(ms(3000));
        let fade = play(&mut source, ms(9000));
        let seconds = fade.len() as f32 / RATE as f32;
        assert!((seconds - 3.0).abs() < 0.01, "it faded for {seconds} s");
        assert!(fade.windows(2).all(|pair| pair[1] <= pair[0]));
        gains.extend(fade);
        assert_soft(&gains);
        assert!(*gains.last().unwrap() < NO_CLICK);
        assert!(source.next().is_none());
    }

    #[test]
    fn playing_again_during_a_stop_brings_the_music_back_from_where_it_was() {
        let (control, mut source) = playing(0.8);
        control.fade_out_and_end(ms(2000));
        let mut gains = play(&mut source, ms(1000));
        control.fade_in(ms(500));
        gains.extend(play(&mut source, ms(1000)));
        assert_soft(&gains);
        assert!((gains.last().unwrap() - 0.8).abs() < 1e-4);
    }

    #[test]
    fn a_pause_says_when_it_is_silent_and_plays_on() {
        let (control, mut source) = playing(1.0);
        control.fade_out(ms(120));
        let mut gains = play(&mut source, ms(100));
        assert!(!control.has_faded_out());
        gains.extend(play(&mut source, ms(100)));
        assert!(control.has_faded_out());
        assert_eq!(*gains.last().unwrap(), 0.0);
        control.fade_in(ms(120));
        assert!(!control.has_faded_out());
        gains.extend(play(&mut source, ms(200)));
        assert_soft(&gains);
        assert_eq!(*gains.last().unwrap(), 1.0);
    }
}
