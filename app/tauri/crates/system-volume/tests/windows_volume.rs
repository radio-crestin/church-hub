//! Windows' own volume, changed for real and put back: run by hand on a
//! Windows computer with a sound output (a virtual one will do):
//! `cargo test -p system-volume --test windows_volume -- --ignored --nocapture`
#![cfg(windows)]

use std::thread;
use std::time::Duration;

use system_volume::SystemVolume;

const SHORT: Duration = Duration::from_millis(700);
const LONG: Duration = Duration::from_secs(5);

#[test]
#[ignore = "changes the computer's volume"]
fn church_hub_and_windows_follow_each_other() {
    let church_hub = SystemVolume::new().expect("Windows' volume can be followed");
    // Somebody at the taskbar's slider: another one, which Church Hub doesn't know of.
    let person = SystemVolume::new().unwrap();
    let start = church_hub.read().expect("the computer has a sound output");
    println!("Windows' volume starts at {}%", start.level);

    let set = church_hub.set(35).unwrap();
    println!("Church Hub set 35%, Windows shows {}%", person.read().unwrap().level);
    assert!(person.read().unwrap().level.abs_diff(35) <= 2);
    assert_eq!(
        church_hub.wait_for_change(set.version, SHORT).unwrap(),
        set,
        "its own change came back to Church Hub"
    );

    let changed = thread::spawn(move || {
        thread::sleep(Duration::from_millis(300));
        person.set(62).unwrap()
    });
    let told = church_hub.wait_for_change(set.version, LONG).unwrap();
    changed.join().unwrap();
    let settled = church_hub.wait_for_change(told.version, SHORT).unwrap();
    println!("Windows was moved to 62%, Church Hub was told {}%", settled.level);
    assert!(settled.level.abs_diff(62) <= 2);

    church_hub.set(start.level).unwrap();
}
