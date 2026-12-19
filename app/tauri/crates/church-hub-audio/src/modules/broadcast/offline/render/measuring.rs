//! A part or excerpt measured as the render passes over it: its own loudness meter, its mono audio kept for the
//! speech and tone analyses, and (an excerpt) its stereo audio to write.

use super::analysis::{speech_ratio, tone};
use super::job::Span;
use super::report::{loudness, SpanReport};
use audio_io::WavWriter;
use ebur128::{EbuR128, Mode};
use std::path::Path;

pub struct Measuring {
    pub excerpt: bool,
    pub span: Span,
    meter: EbuR128,
    short_term: Vec<f64>,
    next_short_term: f64,
    mono: Option<Vec<f32>>,
    stereo: Option<Vec<f32>>,
}

impl Measuring {
    pub fn new(span: &Span, excerpt: bool, rate: u32) -> Result<Self, String> {
        let meter = EbuR128::new(2, rate, Mode::I | Mode::S | Mode::LRA | Mode::TRUE_PEAK)
            .map_err(|e| e.to_string())?;
        Ok(Self {
            excerpt,
            span: span.clone(),
            meter,
            short_term: Vec::new(),
            next_short_term: span.start + 3.0,
            mono: (excerpt || span.speech).then(Vec::new),
            stereo: excerpt.then(Vec::new),
        })
    }

    /// The master's stereo output for a block that starts at `t` seconds.
    pub fn add(&mut self, out: &[f32], t: f64, rate: f64) -> Result<(), String> {
        let frames = out.len() / 2;
        let from = (((self.span.start - t) * rate).max(0.0) as usize).min(frames);
        let to = (((self.span.end - t) * rate).max(0.0) as usize).min(frames);
        if from >= to {
            return Ok(());
        }
        let part = &out[2 * from..2 * to];
        self.meter.add_frames_f32(part).map_err(|e| e.to_string())?;
        if t >= self.next_short_term {
            let st = self.meter.loudness_shortterm().unwrap_or(f64::NEG_INFINITY);
            self.short_term.push(st);
            self.next_short_term += 0.1;
        }
        if let Some(mono) = self.mono.as_mut() {
            mono.extend(part.as_chunks::<2>().0.iter().map(|[l, r]| 0.5 * (l + r)));
        }
        if let Some(stereo) = self.stereo.as_mut() {
            stereo.extend_from_slice(part);
        }
        Ok(())
    }

    /// Measures what was gathered; an excerpt is written to `<dir>/<name>.wav`.
    pub fn finish(self, dir: &Path, rate: u32) -> Result<SpanReport, String> {
        let mut file = None;
        if let Some(stereo) = &self.stereo {
            let path = dir.join(format!("{}.wav", self.span.name));
            write_wav(&path, stereo, rate)?;
            file = Some(path);
        }
        let mono = self.mono.as_deref().unwrap_or_default();
        Ok(SpanReport {
            name: self.span.name.clone(),
            start: self.span.start,
            end: self.span.end,
            loudness: loudness(
                &self.meter,
                &self.short_term,
                self.span.end - self.span.start,
            ),
            speech: (self.span.speech && !mono.is_empty()).then(|| speech_ratio(mono, rate as f32)),
            tone: if mono.is_empty() {
                Vec::new()
            } else {
                tone(mono, rate as f32)
            },
            file,
        })
    }
}

pub fn write_wav(path: &Path, stereo: &[f32], rate: u32) -> Result<(), String> {
    let fail = |e: std::io::Error| format!("{}: {e}", path.display());
    let mut wav = WavWriter::create(path, 2, rate).map_err(fail)?;
    wav.write(stereo).map_err(fail)?;
    wav.finish().map_err(fail)
}
