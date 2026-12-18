//! A CLAP plugin's audio side: its processor, buffers for every port and the parameter rings,
//! all allocated at activation so a block allocates nothing.

use super::host::Host;
use super::params::{event, ParamSink};
use super::ports::{self, Ports};
use crate::backend::{AudioProcess, ParamChange};
use clack_host::events::event_types::ParamValueEvent;
use clack_host::prelude::*;
use rtrb::{Consumer, Producer};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

/// Parameter changes handed to the plugin in one block at most (the rest wait for the next).
pub const MAX_EVENTS: usize = 512;

/// Where the processor goes when the audio side is dropped, for the backend to deactivate it.
pub type Home = Arc<Mutex<Option<PluginAudioProcessor<Host>>>>;

/// The two parameter rings: changes to the plugin, and the ones it makes back.
pub struct Rings {
    pub to_plugin: Consumer<ParamChange>,
    pub from_plugin: Producer<ParamChange>,
    /// How many changes the audio side took off `to_plugin` so far.
    pub applied: Arc<AtomicU64>,
}

pub struct ClapAudio {
    processor: Option<PluginAudioProcessor<Host>>,
    home: Home,
    rings: Rings,
    events: Vec<ParamValueEvent>,
    /// Port → channel → samples.
    inputs: Vec<Vec<Vec<f32>>>,
    outputs: Vec<Vec<Vec<f32>>>,
    input_ports: AudioPorts,
    output_ports: AudioPorts,
    main_in: Option<usize>,
    main_out: Option<usize>,
    capacity: usize,
    steady_time: u64,
}

impl ClapAudio {
    pub fn new(processor: StoppedPluginAudioProcessor<Host>, home: Home, rings: Rings, ports: &Ports, max_block: u32) -> Self {
        let capacity = max_block as usize;
        let buffers = |widths: &[usize]| widths.iter().map(|&n| vec![vec![0.0; capacity]; n]).collect::<Vec<_>>();
        Self {
            processor: Some(processor.into()),
            home,
            rings,
            events: Vec::with_capacity(MAX_EVENTS),
            inputs: buffers(&ports.inputs),
            outputs: buffers(&ports.outputs),
            input_ports: AudioPorts::with_capacity(ports.inputs.iter().sum(), ports.inputs.len()),
            output_ports: AudioPorts::with_capacity(ports.outputs.iter().sum(), ports.outputs.len()),
            main_in: ports.main_in,
            main_out: ports.main_out,
            capacity,
            steady_time: 0,
        }
    }

    /// The changes queued since the last block, as events at its first sample.
    fn take_param_changes(&mut self) {
        self.events.clear();
        let mut taken = 0;
        while self.events.len() < MAX_EVENTS {
            let Ok(change) = self.rings.to_plugin.pop() else { break };
            taken += 1;
            if let Some(event) = event(&change) {
                self.events.push(event);
            }
        }
        if taken > 0 {
            self.rings.applied.fetch_add(taken, Ordering::Release);
        }
    }

    /// Runs the plugin on what's in the port buffers; false when it failed.
    fn run(&mut self, frames: usize) -> bool {
        let Some(processor) = self.processor.as_mut() else { return false };
        let Ok(processor) = processor.ensure_processing_started() else { return false };
        let inputs = self.input_ports.with_input_buffers(self.inputs.iter_mut().map(|port| AudioPortBuffer {
            latency: 0,
            channels: AudioPortBufferType::f32_input_only(port.iter_mut().map(|c| InputChannel::variable(&mut c[..frames]))),
        }));
        let mut outputs = self.output_ports.with_output_buffers(self.outputs.iter_mut().map(|port| AudioPortBuffer {
            latency: 0,
            channels: AudioPortBufferType::f32_output_only(port.iter_mut().map(|c| &mut c[..frames])),
        }));
        let input_events = InputEvents::from_buffer(&self.events);
        let from_plugin = &mut self.rings.from_plugin;
        let mut sink = ParamSink(|change| {
            let _ = from_plugin.push(change);
        });
        let mut output_events = OutputEvents::from_buffer(&mut sink);
        let result = processor.process(&inputs, &mut outputs, &input_events, &mut output_events, Some(self.steady_time), None);
        self.steady_time += frames as u64;
        result.is_ok()
    }
}

impl AudioProcess for ClapAudio {
    fn process(&mut self, inputs: &[&[f32]], outputs: &mut [&mut [f32]], frames: usize) {
        let frames = frames.min(self.capacity);
        self.take_param_changes();
        if let Some(main) = self.main_in {
            ports::feed(inputs, &mut self.inputs[main], frames);
        }
        match (self.run(frames), self.main_out) {
            (true, Some(main)) => ports::collect(&self.outputs[main], outputs, frames),
            _ => outputs.iter_mut().for_each(|c| c[..frames].fill(0.0)),
        }
    }

    /// Stops processing here (the plugin started on this thread's first block, see `run`) and
    /// hands the processor back for the backend to deactivate on the main thread.
    fn stop(&mut self) {
        if let Some(processor) = self.processor.take() {
            let stopped = processor.into_stopped();
            if let Ok(mut home) = self.home.lock() {
                *home = Some(stopped.into());
            }
        }
    }
}

impl Drop for ClapAudio {
    /// Hands the processor back if `stop` didn't (it then stops on the dropping thread).
    fn drop(&mut self) {
        self.stop();
    }
}
