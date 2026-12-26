//! What the mix thread mixes: the master card's blocks as they come, and beside them the extra cards' inputs, brought
//! to the master's clock (`audio_io::ClockedReader`). With no extra card the master's blocks go through as they are.

use super::super::config::MAX_CARDS;
use super::super::layout::Layout;
use super::mix_thread::BLOCK;
use audio_io::{ClockedReader, PulseReader};
use std::collections::VecDeque;

/// Blocks kept for a graph to start on: the longest latency an insert has, and more.
const PAST: usize = 13;

/// The last blocks, laid out one way.
pub struct Frames {
    pub layout: Layout,
    /// Always `PAST` of them, silent before the start; the newest last.
    past: VecDeque<Vec<f32>>,
    /// For each column, where it was in the layout before; none for one that is new.
    before: Vec<Option<usize>>,
}

impl Frames {
    pub fn new(layout: Layout) -> Self {
        let stride = layout.stride();
        Self {
            past: (0..PAST).map(|_| vec![0.0; BLOCK * stride]).collect(),
            before: Vec::with_capacity(stride),
            layout,
        }
    }
}

pub struct Inputs {
    frames: Frames,
    /// Columns came with the layout: their sound starts now, not in the middle of a wave.
    fresh: bool,
    /// The master card's clock; none while there is no extra card.
    pub clock: Option<PulseReader>,
    /// The extra cards that are open, by key.
    feeds: Vec<(u64, Box<ClockedReader>)>,
}

impl Inputs {
    pub fn new(layout: Layout) -> Self {
        Self {
            frames: Frames::new(layout),
            fresh: false,
            clock: None,
            feeds: Vec::with_capacity(MAX_CARDS),
        }
    }

    pub fn layout(&self) -> &Layout {
        &self.frames.layout
    }

    /// The next block to mix, `layout().stride()` wide: the master's `block`, whose first frame is `first` on its
    /// stream, and what the extra cards gave meanwhile. Allocation-free.
    pub fn next(&mut self, block: &[f32], first: u64) -> &[f32] {
        let Frames {
            layout,
            past,
            before,
        } = &mut self.frames;
        past.rotate_left(1);
        let frames = past.back_mut().expect("never empty");
        let (master, stride) = (layout.master, layout.stride());
        if stride == master {
            frames.copy_from_slice(block);
        } else {
            frames.fill(0.0);
            let rows = frames.chunks_exact_mut(stride);
            for (to, from) in rows.zip(block.chunks_exact(master)) {
                to[..master].copy_from_slice(from);
            }
        }
        if let Some(clock) = self.clock.as_mut() {
            let line = clock.read();
            for (key, reader) in &mut self.feeds {
                let card = layout.card(*key);
                // One the graph doesn't take yet is read all the same: it is ready when a new graph does.
                let inputs = card.map_or(&[][..], |card| &card.inputs);
                let sound = reader.read(line, first, BLOCK, inputs);
                let Some(card) = card.filter(|card| !card.inputs.is_empty()) else {
                    continue;
                };
                let rows = frames.chunks_exact_mut(stride);
                for (to, from) in rows.zip(sound.chunks_exact(inputs.len())) {
                    to[card.base..card.base + inputs.len()].copy_from_slice(from);
                }
            }
        }
        if std::mem::take(&mut self.fresh) {
            for (i, row) in frames.chunks_exact_mut(stride).enumerate() {
                let new = row.iter_mut().zip(&*before).filter(|(_, b)| b.is_none());
                new.for_each(|(x, _)| *x *= i as f32 / BLOCK as f32);
            }
        }
        frames
    }

    /// The last blocks, the newest last.
    pub fn past(&self) -> impl ExactSizeIterator<Item = &[f32]> {
        self.frames.past.iter().map(Vec::as_slice)
    }

    /// A card gives sound (again), or is let go; the reader before comes back, to be freed elsewhere.
    pub fn set_feed(
        &mut self,
        key: u64,
        reader: Option<Box<ClockedReader>>,
    ) -> Option<Box<ClockedReader>> {
        let at = self.feeds.iter().position(|(k, _)| *k == key);
        let old = at.map(|at| self.feeds.swap_remove(at).1);
        if let Some(reader) = reader {
            self.feeds.push((key, reader));
        }
        old
    }

    /// Goes over to the layout of `next`, the last blocks with it; `next` takes what was there, to be freed elsewhere.
    /// Allocation-free.
    pub fn change(&mut self, next: &mut Frames) {
        let (from, to) = (self.layout().stride(), next.layout.stride());
        next.before.clear();
        next.before.extend(next.layout.columns_in(self.layout()));
        for (old, new) in self.frames.past.iter().zip(&mut next.past) {
            for (old, new) in old.chunks_exact(from).zip(new.chunks_exact_mut(to)) {
                for (x, column) in new.iter_mut().zip(&next.before) {
                    *x = column.map_or(0.0, |c| old[c]);
                }
            }
        }
        std::mem::swap(&mut self.frames, next);
        self.fresh = true;
    }
}
