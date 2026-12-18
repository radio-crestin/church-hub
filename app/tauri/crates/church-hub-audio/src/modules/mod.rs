//! Every module this build serves, one namespace each.

mod acoustics;
mod devices;
mod measure;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![
        Box::new(devices::Devices),
        Box::new(acoustics::Acoustics),
        Box::new(measure::Measure::default()),
    ]
}
