//! What the detection hears: the role microphones' inputs as their cards give them, before trim and fader, handed on
//! by the mix thread through a ring.

use super::super::layout::Layout;

pub struct Listen {
    /// The card and input (1-based) of each column handed on, and where a block has it now.
    inputs: Vec<(u8, u16)>,
    columns: Vec<Option<usize>>,
    ring: rtrb::Producer<f32>,
}

impl Listen {
    /// `capacity`: the frames a listener that falls behind may miss none of.
    pub fn new(inputs: Vec<(u8, u16)>, capacity: usize) -> (Box<Self>, rtrb::Consumer<f32>) {
        let (ring, reader) = rtrb::RingBuffer::new(capacity * inputs.len().max(1));
        let listen = Self {
            columns: vec![None; inputs.len()],
            inputs,
            ring,
        };
        (Box::new(listen), reader)
    }

    /// The blocks are laid out as `layout` from now on.
    pub fn place(&mut self, layout: &Layout) {
        for (column, (card, source)) in self.columns.iter_mut().zip(&self.inputs) {
            *column = layout.column(*card, *source);
        }
    }

    /// Hands a block on, or drops it when the listener is far behind.
    pub fn push(&mut self, block: &[f32], stride: usize) {
        let samples = block.len() / stride * self.columns.len();
        if let Ok(chunk) = self.ring.write_chunk_uninit(samples) {
            let columns = &self.columns;
            chunk.fill_from_iter(
                block
                    .chunks_exact(stride)
                    .flat_map(|frame| columns.iter().map(|c| c.map_or(0.0, |c| frame[c]))),
            );
        }
    }
}
