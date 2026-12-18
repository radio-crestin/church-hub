use super::object;
use crate::analyzer::run_analyze_audio;
use crate::util::Result;
use serde_json::Value;

/// `analyzeAudio {path | channels + sampleRate, analysis?, channel?}`: a recording's numbers (analyzer/mod.rs).
pub fn analyze_audio(request: &Value) -> Result<Value> {
    run_analyze_audio(object(request, "analyzeAudio")?)
}
