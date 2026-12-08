//! "The source went away", raised at most once by whichever capture thread
//! notices first, and never after the capture was stopped on purpose.

use parking_lot::Mutex;
use std::sync::Arc;

type OnEnd = Box<dyn FnOnce(String) + Send>;

#[derive(Clone)]
pub struct EndSignal(Arc<Mutex<Option<OnEnd>>>);

impl EndSignal {
    pub fn new(on_end: impl FnOnce(String) + Send + 'static) -> EndSignal {
        EndSignal(Arc::new(Mutex::new(Some(Box::new(on_end)))))
    }

    pub fn raise(&self, reason: String) {
        let on_end = self.0.lock().take();
        if let Some(on_end) = on_end {
            on_end(reason);
        }
    }

    /// The capture is being stopped: nothing is raised from now on.
    pub fn disarm(&self) {
        self.0.lock().take();
    }

    pub fn is_armed(&self) -> bool {
        self.0.lock().is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    #[test]
    fn raises_once_and_never_after_disarm() {
        let count = Arc::new(AtomicU32::new(0));
        let counted = count.clone();
        let signal = EndSignal::new(move |_| {
            counted.fetch_add(1, Ordering::SeqCst);
        });
        signal.clone().raise("gone".into());
        signal.raise("again".into());
        assert_eq!(count.load(Ordering::SeqCst), 1);

        let disarmed = EndSignal::new(|_| panic!("raised after disarm"));
        disarmed.disarm();
        disarmed.raise("late".into());
        assert!(!disarmed.is_armed());
    }
}
