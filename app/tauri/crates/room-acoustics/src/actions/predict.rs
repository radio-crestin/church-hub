use super::object;
use crate::predict::run_predict;
use crate::util::Result;
use serde_json::Value;

/// `predict {room, rt60?}`: the room's predicted acoustics from its 3D model (or dimensions) and materials.
/// `room` is the room as the tools pass it (dimensions or geometry, surfaces with materials, speakers and
/// micPositions with positions); `rt60` overrides the predicted low-frequency RT60 for the bass predictions.
/// Response: {room, modes, speakers, stereoTriangle, predictedPositions, placement, note, predictedBass?}.
pub fn predict(request: &Value) -> Result<Value> {
    run_predict(object(request, "predict")?)
}
