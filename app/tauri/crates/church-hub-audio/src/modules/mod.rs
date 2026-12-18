//! Every module this build serves, one namespace each.

mod devices;
mod listen;

use crate::registry::Module;

pub fn all() -> Vec<Box<dyn Module>> {
    vec![
        Box::new(devices::Devices),
        Box::new(listen::Listen::default()),
    ]
}
