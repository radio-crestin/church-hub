/// What the computer plays through now: its default output.
pub trait Output {
    /// Tells one output from another.
    fn id(&self) -> Result<String, String>;
    /// Its volume, 0 to 1, on the scale the system's own slider shows.
    fn volume(&self) -> Result<f32, String>;
    fn set_volume(&self, volume: f32) -> Result<(), String>;
}

/// Finds the default output; an error when the computer has none.
pub type OpenOutput = Box<dyn Fn() -> Result<Box<dyn Output>, String> + Send + Sync>;
