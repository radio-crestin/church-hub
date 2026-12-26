//! Guards what no e2e reaches: how the volume is followed, on a stand-in for
//! the computer's output that rounds it as some sound cards do.

use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use system_volume::{Output, SystemVolume};

const SHORT: Duration = Duration::from_millis(250);
const LONG: Duration = Duration::from_secs(5);

#[derive(Default)]
struct Card {
    id: String,
    volume: f32,
    /// The steps it knows, e.g. 0.05; 0 takes any volume.
    step: f32,
    was_set_to: Vec<f32>,
}

#[derive(Clone, Default)]
struct Computer(Arc<Mutex<Card>>);

impl Output for Computer {
    fn id(&self) -> Result<String, String> {
        Ok(self.0.lock().unwrap().id.clone())
    }

    fn volume(&self) -> Result<f32, String> {
        Ok(self.0.lock().unwrap().volume)
    }

    fn set_volume(&self, volume: f32) -> Result<(), String> {
        let mut card = self.0.lock().unwrap();
        card.volume = if card.step > 0.0 {
            (volume / card.step).round() * card.step
        } else {
            volume
        };
        card.was_set_to.push(volume);
        Ok(())
    }
}

fn computer(volume: f32, step: f32) -> (Computer, Arc<SystemVolume>) {
    let computer = Computer::default();
    {
        let mut card = computer.0.lock().unwrap();
        card.volume = volume;
        card.step = step;
    }
    let output = computer.clone();
    let followed = SystemVolume::of(Box::new(move || Ok(Box::new(output.clone()))));
    (computer, Arc::new(followed))
}

#[test]
fn a_change_from_outside_is_told_at_once() {
    let (computer, followed) = computer(0.5, 0.0);
    let start = followed.read().unwrap();
    assert_eq!(start.level, 50);
    let waiting = followed.clone();
    let told = thread::spawn(move || waiting.wait_for_change(start.version, LONG).unwrap());
    computer.0.lock().unwrap().volume = 0.23;
    let told = told.join().unwrap();
    assert_eq!(told.level, 23);
    assert!(told.version > start.version);
}

#[test]
fn its_own_changes_are_never_told_back_even_when_the_card_rounds_them() {
    let (_, followed) = computer(0.5, 0.05);
    let start = followed.read().unwrap();
    let set = followed.set(32).unwrap();
    assert_eq!(set.level, 32);
    let after = followed.wait_for_change(start.version, SHORT).unwrap();
    assert_eq!(after, set, "the set came back as somebody else's change");
}

#[test]
fn a_change_from_before_a_set_has_an_older_version() {
    let (computer, followed) = computer(0.5, 0.0);
    followed.read().unwrap();
    computer.0.lock().unwrap().volume = 0.9;
    let outside = followed.read().unwrap();
    let set = followed.set(30).unwrap();
    assert!(set.version > outside.version);
}

#[test]
fn a_big_change_glides_there() {
    let (computer, followed) = computer(1.0, 0.0);
    followed.set(0).unwrap();
    let steps = computer.0.lock().unwrap().was_set_to.clone();
    assert!(steps.len() >= 10, "{steps:?}");
    assert!(steps.windows(2).all(|pair| pair[1] < pair[0]), "{steps:?}");
    assert_eq!(*steps.last().unwrap(), 0.0);
}

#[test]
fn another_output_gets_the_volume_there_was() {
    let (computer, followed) = computer(0.4, 0.0);
    let start = followed.read().unwrap();
    {
        let mut card = computer.0.lock().unwrap();
        card.id = "headphones".into();
        card.volume = 1.0;
    }
    assert_eq!(followed.read().unwrap(), start);
    assert_eq!((computer.0.lock().unwrap().volume * 100.0).round(), 40.0);
}
