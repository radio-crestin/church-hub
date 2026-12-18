//! stdout, shared by the request loop and the modules' worker threads: each reply or event is one whole line.

use serde::Serialize;
use serde_json::Value;
use std::io::Write;
use std::sync::{Arc, Mutex};

#[derive(Clone)]
pub struct Out {
    sink: Arc<Mutex<Box<dyn Write + Send>>>,
}

impl Out {
    pub fn stdout() -> Self {
        Self::to(Box::new(std::io::stdout()))
    }

    pub fn to(sink: Box<dyn Write + Send>) -> Self {
        Self {
            sink: Arc::new(Mutex::new(sink)),
        }
    }

    /// An id-less line: `{"event": name, ...fields}`. `fields` must be a JSON object.
    pub fn event(&self, name: &str, fields: Value) {
        let mut line = match fields {
            Value::Object(map) => map,
            other => {
                crate::log!(Error, "event {name}: fields must be an object, got {other}");
                return;
            }
        };
        line.insert("event".into(), Value::String(name.into()));
        self.line(&line);
    }

    pub fn line<T: Serialize>(&self, value: &T) {
        let Ok(mut text) = serde_json::to_string(value) else {
            crate::log!(Error, "a reply could not be written as JSON");
            return;
        };
        text.push('\n');
        let mut sink = self.sink.lock().unwrap_or_else(|p| p.into_inner());
        // The server gone: stdin closes too, and the loop ends there.
        if sink
            .write_all(text.as_bytes())
            .and_then(|_| sink.flush())
            .is_err()
        {
            crate::log!(Debug, "stdout closed");
        }
    }
}

#[cfg(test)]
pub mod capture {
    use super::Out;
    use std::io::Write;
    use std::sync::{Arc, Mutex};

    /// An `Out` whose lines the test reads back.
    #[derive(Clone, Default)]
    pub struct Lines(pub Arc<Mutex<Vec<u8>>>);

    impl Write for Lines {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            self.0.lock().unwrap().extend_from_slice(buf);
            Ok(buf.len())
        }
        fn flush(&mut self) -> std::io::Result<()> {
            Ok(())
        }
    }

    impl Lines {
        pub fn out(&self) -> Out {
            Out::to(Box::new(self.clone()))
        }
        pub fn take(&self) -> Vec<serde_json::Value> {
            let bytes = std::mem::take(&mut *self.0.lock().unwrap());
            String::from_utf8(bytes)
                .unwrap()
                .lines()
                .map(|l| serde_json::from_str(l).unwrap())
                .collect()
        }
    }
}
