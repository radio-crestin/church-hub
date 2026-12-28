//! The render itself: the recording's tracks through the same graph as live, faster than real time. The timeline
//! opens and closes channels as the console's mutes did; with `detect`, the detection and profiles run as live.
//! The tracks are the console's: a channel on another card is silent.
//! The master is written as it goes (a two-hour service never sits in memory) and measured against its own time
//! (the input's minus the graph's latency).

use super::super::super::config::{BroadcastConfig, Mode, Profile};
use super::super::super::detect::detector::{Detector, Listened};
use super::super::super::graph::{Graph, InsertHandle};
use super::super::super::layout::Layout;
use super::super::super::profile;
use super::super::super::run::mix_thread::BLOCK;
use super::super::super::status::node_name;
use super::job::{NamedCue, RenderJob, Span};
use super::measuring::Measuring;
use super::report::{loudness, ModeRow, RenderReport, TraceRow};
use super::tracks::Tracks;
use audio_io::WavWriter;
use ebur128::EbuR128;
use std::path::Path;
use std::time::Instant;

/// What a render runs against, besides its graph.
struct Render<'a> {
    job: &'a RenderJob,
    names: Vec<String>,
    cues: Vec<NamedCue>,
    next_cue: usize,
    timeline_open: Vec<bool>,
    handles: Vec<InsertHandle>,
    profile: Option<String>,
    detector: Option<Detector>,
}

pub fn render(
    job: &RenderJob,
    dir: &Path,
    out: &Path,
    progress: impl Fn(f64),
) -> Result<RenderReport, String> {
    job.validate()?;
    // Off the audio thread: effects that offload work wait for it here, and denormals flush as live.
    church_hub_hostfx::denormals::flush_to_zero();
    church_hub_hostfx::fx::offload::set_blocking(true);
    std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    let mut tracks = Tracks::open(&job.tracks, &job.track_trims_db)?;
    let (rate, sr) = (tracks.rate, f64::from(tracks.rate));
    let first = ((job.start.unwrap_or(0.0).max(0.0) * sr) as u64).min(tracks.frames);
    let last = job
        .end
        .map_or(tracks.frames, |e| ((e * sr) as u64).min(tracks.frames));
    tracks.seek(first)?;
    let console = job.mix.channels.iter().filter(|c| c.card == 0);
    let sources = console.map(|c| usize::from(c.source)).max().unwrap_or(0);
    let stride = job.tracks.len().max(sources);
    let layout = Layout::one_card(stride);
    let mut graph = Graph::build(&job.mix, &layout, rate as f32, BLOCK)?;
    let latency = graph.latency() as u64;
    let mut r = Render::new(job, &graph, rate);
    let mut input = vec![0.0f32; BLOCK * stride];
    let mut wav = WavWriter::create(out, 2, rate).map_err(|e| format!("{}: {e}", out.display()))?;
    let modes =
        (ebur128::Mode::I | ebur128::Mode::S | ebur128::Mode::LRA) | ebur128::Mode::TRUE_PEAK;
    let mut whole = EbuR128::new(2, rate, modes).map_err(|e| e.to_string())?;
    let (mut whole_short, mut whole_next) = (Vec::new(), first as f64 / sr + 3.0);
    let mut pending: Vec<Measuring> = Vec::new();
    for (spans, excerpt) in [(&job.parts, false), (&job.excerpts, true)] {
        for span in spans.iter() {
            pending.push(Measuring::new(span, excerpt, rate)?);
        }
    }
    let (mut active, mut done) = (Vec::new(), Vec::new());
    let (mut trace, mut next_trace, mut mode_rows) = (Vec::new(), first as f64 / sr, Vec::new());
    let (mut graph_seconds, mut worst_block) = (0.0f64, 0.0f64);
    let mut position = first;
    while position < last + latency {
        let frames = (BLOCK as u64).min(last + latency - position) as usize;
        let now = position as f64 / sr;
        r.apply_cues(&mut graph, now, position == first);
        tracks.read(frames, &mut input, stride)?;
        if job.trace_seconds > 0.0 && now >= next_trace {
            r.trace(now, &mut trace);
            next_trace += job.trace_seconds;
        }
        if position < last {
            r.detect(
                &mut graph,
                &input[..frames * stride],
                stride,
                now,
                &mut mode_rows,
            );
        }
        let started = Instant::now();
        let mixed = graph.process(&input, stride, frames);
        let took = started.elapsed().as_secs_f64();
        graph_seconds += took;
        worst_block = worst_block.max(took / (frames as f64 / sr));
        // Output time: the input's minus the latency; what comes out before it is the graph filling.
        if position + frames as u64 > first + latency {
            let skip = (first + latency).saturating_sub(position) as usize;
            let mixed = &mixed[2 * skip..2 * frames];
            let t = (position + skip as u64 - latency) as f64 / sr;
            wav.write(mixed).map_err(|e| e.to_string())?;
            whole.add_frames_f32(mixed).map_err(|e| e.to_string())?;
            if t >= whole_next {
                whole_short.push(whole.loudness_shortterm().unwrap_or(f64::NEG_INFINITY));
                whole_next += 0.1;
            }
            let end_t = t + (mixed.len() / 2) as f64 / sr;
            let (starting, waiting): (Vec<_>, Vec<_>) =
                pending.into_iter().partition(|m| m.span.start < end_t);
            pending = waiting;
            active.extend(starting);
            for m in active.iter_mut() {
                m.add(mixed, t, sr)?;
            }
            let (ended, going): (Vec<_>, Vec<_>) =
                active.into_iter().partition(|m| m.span.end <= end_t);
            active = going;
            for m in ended {
                done.push((m.excerpt, m.finish(dir, rate)?));
            }
        }
        position += frames as u64;
        if (position - first) % (BLOCK as u64 * 500) < BLOCK as u64 {
            progress((position - first) as f64 / (last - first + latency).max(1) as f64);
        }
    }
    wav.finish()
        .map_err(|e| format!("{}: {e}", out.display()))?;
    for m in active {
        done.push((m.excerpt, m.finish(dir, rate)?));
    }
    let seconds = (last - first) as f64 / sr;
    let order = |name: &str, spans: &[Span]| {
        spans
            .iter()
            .position(|s| s.name == name)
            .unwrap_or(usize::MAX)
    };
    let (excerpts, parts): (Vec<_>, Vec<_>) = done.into_iter().partition(|(excerpt, _)| *excerpt);
    let mut excerpts: Vec<_> = excerpts.into_iter().map(|(_, s)| s).collect();
    let mut parts: Vec<_> = parts.into_iter().map(|(_, s)| s).collect();
    parts.sort_by_key(|s| order(&s.name, &job.parts));
    excerpts.sort_by_key(|s| order(&s.name, &job.excerpts));
    Ok(RenderReport {
        whole: loudness(&whole, &whole_short, seconds),
        parts,
        excerpts,
        seconds,
        sample_rate: rate,
        graph_load: graph_seconds / seconds.max(1e-9),
        worst_block_load: worst_block,
        latency_samples: latency as usize,
        output: out.to_path_buf(),
        trace,
        modes: mode_rows,
        quiet_levels: r.detector.map(|d| d.quiet_levels()).unwrap_or_default(),
    })
}

impl<'a> Render<'a> {
    fn new(job: &'a RenderJob, graph: &Graph, rate: u32) -> Self {
        let mix = &job.mix;
        let mut cues = job.timeline.clone();
        cues.sort_by(|a, b| a.at.total_cmp(&b.at));
        let detector = (job.detect && mix.detect.enabled).then(|| {
            let d = &mix.detect;
            let roles: Vec<&String> = d.speech.iter().chain(&d.team).chain(&d.room).collect();
            let listened = mix
                .channels
                .iter()
                .filter(|c| c.card == 0 && roles.contains(&&c.name))
                .map(|c| Listened {
                    name: c.name.clone(),
                    column: usize::from(c.source) - 1,
                    may_be_gone: false,
                })
                .collect();
            let mut d = Detector::new(&mix.detect, listened, rate as f32);
            d.remember(&job.quiet_levels);
            d
        });
        let mut r = Self {
            job,
            names: mix.channels.iter().map(|c| c.name.to_lowercase()).collect(),
            cues,
            next_cue: 0,
            timeline_open: vec![false; mix.channels.len()],
            handles: graph.inserts(),
            profile: None,
            detector,
        };
        // A scene's rule (or the quiet mode's) holds from the start.
        r.switch_profile(
            profile::resolve(mix, None, job.scene.as_deref(), Mode::Quiet)
                .map(|(p, _)| p.name.clone()),
        );
        r
    }

    fn mix(&self) -> &'a BroadcastConfig {
        &self.job.mix
    }

    fn active(&self) -> Option<&'a Profile> {
        let mix = self.mix();
        self.profile
            .as_deref()
            .and_then(|n| mix.profiles.iter().find(|p| p.name == n))
    }

    fn switch_profile(&mut self, next: Option<String>) {
        if next == self.profile {
            return;
        }
        let mix = self.mix();
        let find = |n: &Option<String>| {
            n.as_deref()
                .and_then(|n| mix.profiles.iter().find(|p| p.name == n))
        };
        profile::switch(mix, &self.handles, find(&self.profile), find(&next));
        self.profile = next;
    }

    fn sync_opens(&self, graph: &mut Graph, jump: bool) {
        for (c, ch) in self.mix().channels.iter().enumerate() {
            let open = self.timeline_open[c] && profile::allows(self.active(), &ch.name);
            if jump {
                graph.jump_open(c, open);
            } else {
                graph.set_open(c, open);
            }
        }
    }

    /// Opens what the timeline says from `now` on (at the very start without a fade).
    fn apply_cues(&mut self, graph: &mut Graph, now: f64, start: bool) {
        let mut changed = start;
        while self.next_cue < self.cues.len() && self.cues[self.next_cue].at <= now {
            let open: Vec<String> = self.cues[self.next_cue]
                .open
                .iter()
                .map(|n| n.to_lowercase())
                .collect();
            for (c, name) in self.names.iter().enumerate() {
                self.timeline_open[c] = open.contains(name);
            }
            self.next_cue += 1;
            changed = true;
        }
        if changed {
            self.sync_opens(graph, start);
        }
    }

    fn trace(&self, now: f64, rows: &mut Vec<TraceRow>) {
        for h in &self.handles {
            for (meter, value) in h.shared.meters() {
                rows.push(TraceRow {
                    t: (now * 100.0).round() / 100.0,
                    at: node_name(self.mix(), h.node),
                    insert: h.id.clone(),
                    meter: meter.into(),
                    value,
                });
            }
        }
    }

    /// Feeds the detection the raw inputs; on each decision the profile follows it, as live.
    fn detect(
        &mut self,
        graph: &mut Graph,
        input: &[f32],
        stride: usize,
        now: f64,
        rows: &mut Vec<ModeRow>,
    ) {
        let Some(d) = self.detector.as_mut() else {
            return;
        };
        let windows = d.windows();
        d.push(input, stride);
        if d.windows() == windows {
            return;
        }
        let status = d.status.clone();
        let next = profile::resolve(self.mix(), None, self.job.scene.as_deref(), status.mode)
            .map(|(p, _)| p.name.clone());
        if next != self.profile {
            self.switch_profile(next);
            self.sync_opens(graph, false);
        }
        rows.push(ModeRow {
            t: (now * 10.0).round() / 10.0,
            mode: status.mode,
            scores: status.scores,
            room_music: status.room_music,
            profile: self.profile.clone(),
        });
    }
}
