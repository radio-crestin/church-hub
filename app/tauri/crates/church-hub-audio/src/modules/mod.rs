//! Every module this build serves, one namespace each.

mod acoustics;
mod broadcast;
mod card;
mod devices;
mod fx;
mod listen;
mod measure;
mod mix_files;
mod mix_render;
mod monitor;
mod play;
mod record;
mod sinc_resampler;
mod speech;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![
        Box::new(devices::Devices),
        Box::<fx::Fx>::default(),
        Box::<record::Record>::default(),
        Box::<play::Play>::default(),
        Box::new(acoustics::Acoustics),
        Box::new(measure::Measure::default()),
        Box::new(listen::Listen::default()),
        Box::new(monitor::Monitor::default()),
        Box::<broadcast::Broadcast>::default(),
        Box::<card::Card>::default(),
        Box::<speech::Speech>::default(),
    ]
}
