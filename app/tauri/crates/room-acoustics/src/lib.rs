//! Church Hub's room acoustics: predictions from a room's 3D model and materials, and the analysis of measured
//! impulse responses, as JSON in and JSON out. Pure maths: no audio devices, network or Python. The audio process
//! (church-hub-audio) serves these as its `room.*` actions through `actions::handle`.
//!
//! Entry points (each takes the request's JSON and returns the response's JSON, errors as `Result`):
//! - `predict`: per speaker at the position it serves, direct sound, early reflections, SBIR and modes; the room's
//!   predicted RT60 and modes; placement advice; predicted bass curves.
//! - `room_view`: predict's result plus the data the room views draw (absorption per surface, mode pressure and
//!   bass spread over the floor; traced decay and per-speaker energy-time curves when a ray tracer is present).
//! - `analyze`: measured captures (impulse responses, or sweep recordings to deconvolve) into the frequency
//!   response, level, arrival, polarity and RT60 per speaker, alignment, and suggested PEQ, delay and gain.
//! - `analyze_audio`: a recording's spectrum, levels, feedback, clipping, noise floor, phase and crest factor.
//! - `design_peq` and `eq_response`: the PEQ fit to any response, and what a set of bands does.

pub mod actions;
pub mod analyze;
pub mod analyzer;
pub mod calibration;
pub mod capture_ir;
pub mod capture_quality;
pub mod crossover;
pub mod directivity;
pub mod dsp;
pub mod eigen;
pub mod filters;
pub mod geometry;
pub mod materials;
pub mod mix;
pub mod modes;
pub mod peq;
pub mod placement;
pub mod predict;
pub mod predicted_rt60;
pub mod profiles;
pub mod py;
pub mod reflections;
pub mod reverb;
pub mod room_view;
pub mod roommodes;
pub mod sbir;
pub mod signals;
pub mod spectrum;
pub mod timing;
pub mod traced_energy;
pub mod util;
pub mod value;
pub mod vec3;

pub use actions::{analyze, analyze_audio, design_peq, eq_response, handle, handle_cancellable, predict, room_view, ACTIONS};
pub use util::{Result, UserError};
