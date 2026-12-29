use super::detector::{Detector, Listened};
use crate::modules::broadcast::config::{DetectConfig, Mode};

const RATE: f32 = 48_000.0;
const NAMES: [&str; 4] = ["Pulpit", "Vocal 1", "Vocal 2", "Room"];

fn detector() -> Detector {
    let config = DetectConfig {
        enabled: true,
        speech: vec!["Pulpit".into()],
        team: vec!["Vocal 1".into(), "Vocal 2".into()],
        room: vec!["Room".into()],
        ..Default::default()
    };
    let listened = NAMES
        .iter()
        .enumerate()
        .map(|(column, name)| Listened {
            name: name.to_string(),
            column,
            may_be_gone: false,
        })
        .collect();
    Detector::new(&config, listened, RATE)
}

/// `seconds` of noise, each column at its own level (dB), fed in 10 ms blocks. Returns the modes it changed to.
fn feed(d: &mut Detector, seed: &mut u32, levels_db: [f32; 4], seconds: f32) -> Vec<Mode> {
    let gains = levels_db.map(|db| 10f32.powf(db / 20.0));
    let block = (RATE / 100.0) as usize;
    let mut frames = vec![0.0; block * 4];
    let mut changes = Vec::new();
    for _ in 0..(seconds * 100.0) as usize {
        for frame in frames.as_chunks_mut::<4>().0 {
            for (x, g) in frame.iter_mut().zip(gains) {
                *seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                *x = g * ((*seed >> 8) as f32 / (1 << 24) as f32 * 2.0 - 1.0);
            }
        }
        changes.extend(d.push(&frames, 4));
    }
    changes
}

const QUIET: [f32; 4] = [-60.0; 4];

#[test]
fn learns_the_quiet_then_hears_speech_and_a_song() {
    let mut d = detector();
    let mut seed = 1;
    assert!(feed(&mut d, &mut seed, QUIET, 58.0).is_empty());
    assert!(d.status.warming_up, "a minute of listening comes first");
    assert!(feed(&mut d, &mut seed, QUIET, 2.0).is_empty());
    assert!(!d.status.warming_up);
    // The pulpit speaks: it must hold 6 s before the mix follows.
    assert!(feed(&mut d, &mut seed, [-25.0, -60.0, -60.0, -50.0], 4.0).is_empty());
    assert_eq!(
        feed(&mut d, &mut seed, [-25.0, -60.0, -60.0, -50.0], 4.0),
        vec![Mode::Speech]
    );
    // A pause keeps the mode.
    assert!(feed(&mut d, &mut seed, QUIET, 10.0).is_empty());
    // The team sings: the pulpit hears them too, but the two vocals decide.
    let song = feed(&mut d, &mut seed, [-35.0, -20.0, -22.0, -40.0], 8.0);
    assert_eq!(song, vec![Mode::Song]);
    assert!(d.status.scores.team > 25.0, "{:?}", d.status.scores);
}

#[test]
fn a_new_detector_with_the_quiet_levels_decides_without_warming_up() {
    let mut first = detector();
    let mut seed = 7;
    feed(&mut first, &mut seed, QUIET, 62.0);
    let quiet = first.quiet_levels();
    assert_eq!(quiet.len(), 4);
    assert!(
        quiet.values().all(|db| (-70.0..-60.0).contains(db)),
        "{quiet:?}"
    );
    let mut next = detector();
    next.remember(&quiet);
    // Only the room mic hears someone: a prayer, after the hold.
    let heard = feed(&mut next, &mut seed, [-60.0, -60.0, -60.0, -30.0], 8.0);
    assert_eq!(heard, vec![Mode::Prayer]);
    assert!(!next.status.warming_up);
    assert_eq!(next.status.best_room.as_deref(), Some("Room"));
}
