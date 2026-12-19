//! A render of a made-up recording: a voice that speaks in bursts on track 1, a quiet room on track 2.

use super::job::{plain_name, RenderJob};
use super::run::render;
use crate::out::capture::Lines;
use crate::serve::{reply_to as request, Server};
use audio_io::{WavReader, WavWriter};
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

const RATE: u32 = 48_000;
const SECONDS: usize = 12;

fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("church-hub-render-{name}-{}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

/// Track 1: a 300 Hz voice, half a second on, a quarter off. Track 2: quiet noise.
fn recording(dir: &Path) -> Vec<PathBuf> {
    let mut seed = 3u32;
    let mut noise = move || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (seed >> 8) as f32 / (1 << 24) as f32 * 2.0 - 1.0
    };
    let frames = RATE as usize * SECONDS;
    let voice: Vec<f32> = (0..frames)
        .map(|i| {
            let t = i as f32 / RATE as f32;
            let on = (t % 0.75) < 0.5;
            if on {
                0.3 * (std::f32::consts::TAU * 300.0 * t).sin()
            } else {
                0.0
            }
        })
        .collect();
    let room: Vec<f32> = (0..frames).map(|_| 0.003 * noise()).collect();
    [("voice", voice), ("room", room)]
        .into_iter()
        .map(|(name, samples)| {
            let path = dir.join(format!("{name}.wav"));
            let mut wav = WavWriter::create(&path, 1, RATE).unwrap();
            wav.write(&samples).unwrap();
            wav.finish().unwrap();
            path
        })
        .collect()
}

fn job(tracks: Vec<PathBuf>) -> Value {
    json!({
        "tracks": tracks,
        "mix": {
            "channels": [
                { "name": "Voice", "source": 1, "follow": "alwaysOn" },
                { "name": "Room", "source": 2, "follow": "alwaysOn" },
            ],
            "output": { "target": "none" },
        },
        "timeline": [{ "at": 0, "open": ["voice"] }, { "at": 6, "open": ["Voice", "Room"] }],
        "parts": [
            { "name": "Sermon", "start": 0, "end": 6, "speech": true },
            { "name": "Both", "start": 6, "end": 12 },
        ],
        "excerpts": [{ "name": "clip", "start": 2, "end": 4 }],
    })
}

#[test]
fn renders_a_recording_through_the_mix_and_measures_it() {
    let dir = folder("measure");
    let job: RenderJob = serde_json::from_value(job(recording(&dir))).unwrap();
    let out = dir.join("master.wav");
    let report = render(&job, &dir, &out, |_| {}).unwrap();

    assert_eq!(report.seconds, SECONDS as f64);
    assert_eq!(
        WavReader::open(&out).unwrap().frames(),
        (RATE as usize * SECONDS) as u64
    );
    let names: Vec<&str> = report.parts.iter().map(|p| p.name.as_str()).collect();
    assert_eq!(names, ["Sermon", "Both"]);
    let sermon = &report.parts[0];
    assert!(sermon.loudness.integrated_lufs.is_finite(), "{sermon:?}");
    let speech = sermon.speech.as_ref().expect("a spoken part has its ratio");
    assert!(speech.ratio_db > 30.0, "pauses are silent: {speech:?}");
    assert!(report.parts[1].speech.is_none());
    let tone = &sermon.tone;
    let band = |name: &str| tone.iter().find(|(b, _)| b == name).unwrap().1;
    assert!(
        band("250-500") > band("2000-4000") + 20.0,
        "a 300 Hz voice: {tone:?}"
    );

    let clip = &report.excerpts[0];
    let file = clip.file.as_ref().unwrap();
    assert_eq!(file, &dir.join("clip.wav"));
    assert_eq!(WavReader::open(file).unwrap().frames(), 2 * RATE as u64);
    assert!(
        report.trace.iter().any(|r| r.insert == "safety"),
        "the safety limiter's meters are traced"
    );
    assert!(
        report.graph_load < 1.0,
        "faster than real time: {}",
        report.graph_load
    );
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn runs_the_detection_as_live_when_asked() {
    let dir = folder("detect");
    let mut value = job(recording(&dir));
    value["mix"]["detect"] = json!({ "enabled": true, "speech": ["Voice"], "room": ["Room"] });
    value["detect"] = json!(true);
    value["quietLevels"] = json!({ "Voice": -90.0, "Room": -55.0 });
    let job: RenderJob = serde_json::from_value(value).unwrap();
    let report = render(&job, &dir, &dir.join("master.wav"), |_| {}).unwrap();
    assert_eq!(report.modes.len(), SECONDS / 2, "a decision every 2 s");
    assert_eq!(
        report.modes.last().unwrap().mode,
        crate::modules::broadcast::config::Mode::Speech
    );
    assert_eq!(report.quiet_levels.len(), 2, "{:?}", report.quiet_levels);
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn refuses_what_it_cannot_render_before_reading() {
    for bad in ["", "../sermon", "..\\sermon", "a/b", "C:x", ".hidden", ".."] {
        assert!(!plain_name(bad), "{bad:?}");
    }
    assert!(plain_name("speech 1"));
    let dir = folder("refuse");
    let mut bad = job(vec![dir.join("none.wav")]);
    bad["excerpts"][0]["name"] = json!("../../escape");
    let job: RenderJob = serde_json::from_value(bad.clone()).unwrap();
    assert!(job.validate().unwrap_err().contains("plain file name"));
    bad["excerpts"] = json!([]);
    bad["timeline"][0]["open"] = json!(["Organ"]);
    let job: RenderJob = serde_json::from_value(bad).unwrap();
    assert!(job.validate().unwrap_err().contains("\"Organ\""));
    let _ = std::fs::remove_dir_all(&dir);
}

#[test]
fn the_render_action_reports_by_events_and_runs_one_at_a_time() {
    let dir = folder("action");
    let lines = Lines::default();
    let mut server = Server::new(lines.out(), crate::modules::all());
    let args = json!({ "job": job(recording(&dir)), "dir": dir, "out": dir.join("master.wav") });
    let started = request(&mut server, &lines, "broadcast.render", args.clone());
    assert_eq!(started["result"]["started"], true, "{started}");
    let second = request(&mut server, &lines, "broadcast.render", args);
    assert!(
        second["error"].to_string().contains("A render is running"),
        "{second}"
    );
    let until = Instant::now() + Duration::from_secs(60);
    let mut seen = Vec::new();
    while Instant::now() < until
        && !seen
            .iter()
            .any(|l: &Value| l["event"] == "broadcast.renderDone")
    {
        std::thread::sleep(Duration::from_millis(50));
        seen.extend(lines.take());
    }
    let done = seen
        .iter()
        .find(|l| l["event"] == "broadcast.renderDone")
        .expect("renderDone");
    assert!(
        done["report"]["whole"]["integratedLufs"].as_f64().unwrap() > -40.0,
        "{done}"
    );
    assert!(seen
        .iter()
        .any(|l| l["event"] == "broadcast.renderProgress"));
    let _ = std::fs::remove_dir_all(&dir);
}
