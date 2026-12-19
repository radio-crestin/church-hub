//! Where a monitor's audio comes from: the console's mix on the card's inputs, or the broadcast mix's monitor
//! point (the livestream's own mix, solo included).

use crate::modules::broadcast::monitor_source::MonitorFeed;
use audio_io::TapReader;

pub enum Input {
    Card(TapReader),
    Broadcast(MonitorFeed),
}

impl Input {
    /// Whatever arrived since the last read, interleaved, appended to `out`.
    pub fn read_into(&mut self, out: &mut Vec<f32>) {
        match self {
            Input::Card(reader) => {
                reader.read_into(out);
            }
            Input::Broadcast(feed) => feed.read_into(out),
        }
    }

    /// The source stopped for good (the broadcast mix did): the monitor ends.
    pub fn ended(&self) -> bool {
        match self {
            Input::Card(_) => false,
            Input::Broadcast(feed) => feed.ended(),
        }
    }
}
