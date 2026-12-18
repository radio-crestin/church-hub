//! Every module this build serves, one namespace each.

mod devices;
mod listen;
mod monitor;
mod play;
mod record;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![
        Box::new(devices::Devices),
        Box::<record::Record>::default(),
        Box::<play::Play>::default(),
        Box::new(listen::Listen::default()),
        Box::new(monitor::Monitor::default()),
    ]
}
