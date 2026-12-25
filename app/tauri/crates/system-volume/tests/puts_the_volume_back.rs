//! Guards the check of `windows_volume.rs`, which runs on somebody's computer:
//! on a stand-in for it, the sound is as it was however the check ends.

mod support;

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use support::{follow_each_other, with_the_volume_put_back, Guard, Sound, Speaker, CHECK_LIMIT};
use system_volume::{OpenOutput, Output};

/// A church's mixer, left at nothing and muted.
const SILENT: Sound = Sound {
    volume: 0.0,
    muted: true,
};
const PLAYING: Sound = Sound {
    volume: 0.4737,
    muted: false,
};

#[derive(Default)]
struct State {
    sound: Option<Sound>,
    /// What it was after each change.
    seen: Vec<Sound>,
    unmutes_when_raised: bool,
    cannot_be_muted: bool,
    /// Another output took its place as the default one.
    default_is_another: bool,
}

#[derive(Clone)]
struct Computer(Arc<Mutex<State>>);

impl Computer {
    fn with(sound: Option<Sound>) -> Self {
        Self(Arc::new(Mutex::new(State {
            sound,
            ..State::default()
        })))
    }

    fn church_hubs_way(&self) -> OpenOutput {
        let output = self.clone();
        Box::new(move || Ok(Box::new(output.clone())))
    }

    fn change(&self, change: impl FnOnce(&mut Sound, bool)) {
        let mut state = self.0.lock().unwrap();
        let unmutes = state.unmutes_when_raised;
        let mut sound = state.sound.expect("only an output is changed");
        change(&mut sound, unmutes);
        state.sound = Some(sound);
        state.seen.push(sound);
    }

    fn check(
        &self,
        limit: Duration,
        check: impl FnOnce(&Guard) -> Result<(), String> + Send + 'static,
    ) -> Result<(), String> {
        let speaker = Arc::new(self.clone());
        with_the_volume_put_back(move || Ok(speaker), limit, check)
    }

    fn check_following(&self) -> Result<(), String> {
        let way = self.church_hubs_way();
        self.check(CHECK_LIMIT, move |guard| follow_each_other(guard, way))
    }

    fn seen(&self) -> Vec<Sound> {
        self.0.lock().unwrap().seen.clone()
    }
}

impl Speaker for Computer {
    fn id(&self) -> String {
        "speakers".into()
    }

    fn name(&self) -> String {
        "Speakers".into()
    }

    fn sound(&self) -> Result<Sound, String> {
        self.0.lock().unwrap().sound.ok_or("no output".into())
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        self.change(|sound, unmutes| {
            sound.muted &= !(unmutes && volume > sound.volume);
            sound.volume = volume;
        });
        Ok(())
    }

    fn mute(&self) -> Result<(), String> {
        if self.0.lock().unwrap().cannot_be_muted {
            return Err("it can't be muted".into());
        }
        self.change(|sound, _| sound.muted = true);
        Ok(())
    }
}

impl Output for Computer {
    fn id(&self) -> Result<String, String> {
        let another = self.0.lock().unwrap().default_is_another;
        Ok(if another { "headphones" } else { "speakers" }.into())
    }

    fn volume(&self) -> Result<f32, String> {
        Ok(self.sound()?.volume)
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        Speaker::set_volume(self, volume)
    }
}

#[test]
fn a_muted_output_at_nothing_passes_and_stays_muted_throughout() {
    let computer = Computer::with(Some(SILENT));
    computer.check_following().unwrap();
    assert_eq!(computer.sound(), Ok(SILENT));
    let seen = computer.seen();
    assert!(seen.len() > 3, "{seen:?}");
    assert!(seen.iter().all(|sound| sound.muted), "{seen:?}");
    assert!(seen.iter().all(|sound| sound.volume <= 0.3), "{seen:?}");
}

#[test]
fn an_output_that_plays_passes_never_louder_and_gets_its_exact_volume_back() {
    let computer = Computer::with(Some(PLAYING));
    computer.check_following().unwrap();
    assert_eq!(computer.sound(), Ok(PLAYING));
    let seen = computer.seen();
    assert!(seen.len() > 3, "{seen:?}");
    let louder = |sound: &Sound| sound.volume > PLAYING.volume;
    assert!(!seen.iter().any(louder), "{seen:?}");
}

#[test]
fn a_computer_that_unmutes_when_raised_is_muted_at_once_and_left() {
    let computer = Computer::with(Some(SILENT));
    computer.0.lock().unwrap().unmutes_when_raised = true;
    let stopped = computer.check_following().unwrap_err();
    assert!(stopped.starts_with("STOPPED"), "{stopped}");
    assert_eq!(computer.sound(), Ok(SILENT));
    let seen = computer.seen();
    let unmuted: Vec<_> = seen.iter().filter(|sound| !sound.muted).collect();
    assert_eq!(unmuted.len(), 1, "{seen:?}");
    assert_eq!(unmuted[0].volume, 0.01);
    assert!(seen[1].muted, "{seen:?}");
}

#[test]
fn the_volume_goes_back_also_when_it_cannot_be_muted_again() {
    let computer = Computer::with(Some(SILENT));
    computer.0.lock().unwrap().cannot_be_muted = true;
    let unmuted = computer.clone();
    let failed = computer.check(CHECK_LIMIT, move |_| {
        unmuted.change(|sound, _| {
            *sound = Sound {
                volume: 0.3,
                muted: false,
            }
        });
        Ok(())
    });
    assert_eq!(failed, Err("it can't be muted".to_string()));
    assert_eq!(computer.sound().unwrap().volume, 0.0);
}

#[test]
fn another_default_output_is_left_alone() {
    let computer = Computer::with(Some(SILENT));
    let another = Computer::with(Some(PLAYING));
    another.0.lock().unwrap().default_is_another = true;
    let way = another.church_hubs_way();
    let stopped = computer
        .check(CHECK_LIMIT, move |guard| follow_each_other(guard, way))
        .unwrap_err();
    assert!(stopped.starts_with("STOPPED"), "{stopped}");
    assert_eq!(another.seen(), []);
    assert_eq!(computer.sound(), Ok(SILENT));
}

#[test]
fn a_computer_that_does_not_follow_fails_the_check() {
    let computer = Computer::with(Some(SILENT));
    let way = Computer::with(Some(SILENT)).church_hubs_way();
    let failed = computer.check(CHECK_LIMIT, move |guard| follow_each_other(guard, way));
    let why = "the computer did not follow Church Hub";
    assert_eq!(failed, Err(why.to_string()));
    assert_eq!(computer.sound(), Ok(SILENT));
}

#[test]
fn the_sound_is_put_back_when_the_check_fails_panics_or_hangs() {
    type Ending = fn() -> Result<(), String>;
    let endings: [(&str, Ending); 3] = [
        ("wrong volume", || Err("wrong volume".into())),
        ("it panicked", || panic!("on purpose")),
        ("not done after 300ms", || {
            thread::sleep(Duration::from_secs(60));
            Ok(())
        }),
    ];
    for before in [SILENT, PLAYING] {
        for (why, ending) in endings {
            let computer = Computer::with(Some(before));
            let moved = computer.clone();
            let started = Instant::now();
            let failed = computer.check(Duration::from_millis(300), move |_| {
                Speaker::set_volume(&moved, 0.25)?;
                ending()
            });
            assert_eq!(failed, Err(why.to_string()));
            assert_eq!(computer.sound(), Ok(before), "{why}");
            assert!(started.elapsed() < Duration::from_secs(5), "{why}");
        }
    }
}

#[test]
fn after_its_time_is_up_the_check_changes_nothing_more() {
    let computer = Computer::with(Some(SILENT));
    let way = computer.church_hubs_way();
    let failed = computer.check(Duration::from_millis(300), move |guard| {
        let output = guard.around(way)()?;
        output.set_volume(0.2)?;
        // Long after the volume was put back.
        thread::sleep(Duration::from_millis(1500));
        output.set_volume(0.3)
    });
    assert!(failed.is_err());
    thread::sleep(Duration::from_millis(1500));
    assert_eq!(computer.sound(), Ok(SILENT));
}

#[test]
fn without_an_output_to_use_nothing_is_changed() {
    let too_quiet = Sound {
        volume: 0.04,
        muted: false,
    };
    let none = Computer::with(None);
    let not_run = none.check_following().unwrap_err();
    assert!(not_run.starts_with("NOT RUN"), "{not_run}");
    assert_eq!(none.seen(), []);

    let quiet = Computer::with(Some(too_quiet));
    let not_run = quiet.check_following().unwrap_err();
    assert!(not_run.starts_with("NOT RUN"), "{not_run}");
    assert_eq!(quiet.seen(), []);
}
