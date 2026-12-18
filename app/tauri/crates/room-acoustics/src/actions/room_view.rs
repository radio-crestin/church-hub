use super::object;
use crate::room_view::run_room_view;
use crate::util::Result;
use serde_json::Value;

/// `roomView {room, rt60?}`: predict's response plus `view`, what the room views and room_acoustics_map draw:
/// {bands, surfaces (absorption, scattering), field (mode pressure and bass spread over the floor), decay,
/// speakers (energy-time curve, C50, C80, DRR, critical distance), traced}. `decay` and `speakers` need a ray
/// tracer (`traced`), else they are null and empty.
pub fn room_view(request: &Value) -> Result<Value> {
    run_room_view(object(request, "roomView")?)
}
