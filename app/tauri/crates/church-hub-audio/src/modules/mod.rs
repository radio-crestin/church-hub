//! Every module this build serves, one namespace each.

mod devices;
mod record;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![Box::new(devices::Devices), Box::<record::Record>::default()]
}
