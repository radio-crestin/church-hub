//! Every module this build serves, one namespace each.

mod devices;
mod fx;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![Box::new(devices::Devices), Box::<fx::Fx>::default()]
}
