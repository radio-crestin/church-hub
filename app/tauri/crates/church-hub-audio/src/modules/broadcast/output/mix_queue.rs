//! The mix's finished blocks on their way to the output thread, each with its place on the card's stream. The output
//! plays every one the same time after the card recorded it: a block that comes after its turn is thrown away, and the
//! mix goes on where it was, in step with the backup.

use crate::modules::broadcast::run::mix_thread::BLOCK;

const BLOCK_FRAMES: u64 = BLOCK as u64;
/// The mix has this long to be there: a card hands its sound over in lumps of up to 1024 frames, and a busy computer
/// runs the threads late.
pub const WAIT_FRAMES: u64 = 4 * BLOCK_FRAMES;
/// As many misses within a minute are a card with larger lumps, or a computer that is always late: the mix gets a
/// block more, up to `MAX_WAIT_FRAMES`.
const OFTEN: u32 = 10;
const MINUTE_FRAMES: u64 = 6_000 * BLOCK_FRAMES;
const MAX_WAIT_FRAMES: u64 = 10 * BLOCK_FRAMES;
const CAPACITY_BLOCKS: usize = 32;

pub struct MixBlock {
    /// The card's stream position of what it was mixed from.
    at: u64,
    pub sound: [f32; 2 * BLOCK],
}

impl MixBlock {
    pub fn new(at: u64, stereo: &[f32]) -> Self {
        let mut sound = [0.0; 2 * BLOCK];
        sound.copy_from_slice(stereo);
        Self { at, sound }
    }
}

pub struct MixQueue {
    blocks: rtrb::Consumer<MixBlock>,
    /// How long after the card recorded it the mix plays; known once its first block is here.
    behind: Option<u64>,
    playing: bool,
    /// The misses since that place on the card's stream.
    misses: (u64, u32),
}

impl MixQueue {
    pub fn new() -> (rtrb::Producer<MixBlock>, Self) {
        let (producer, blocks) = rtrb::RingBuffer::new(CAPACITY_BLOCKS);
        let queue = Self {
            blocks,
            behind: None,
            playing: false,
            misses: (0, 0),
        };
        (producer, queue)
    }

    /// How long after the card recorded it the mix plays, in frames.
    pub fn behind(&self) -> u64 {
        self.behind.unwrap_or(WAIT_FRAMES)
    }

    /// The block whose turn it is while the output is at `now` on the card's stream; None: it isn't there in time.
    pub fn take(&mut self, now: u64) -> Option<MixBlock> {
        let block = self.due(now);
        if self.playing && block.is_none() {
            self.missed(now);
        }
        self.playing = block.is_some();
        block
    }

    fn due(&mut self, now: u64) -> Option<MixBlock> {
        let first = self.blocks.peek().ok()?.at;
        // Both threads read the card in blocks, begun at different frames of it.
        let apart = (now as i64 - first as i64).rem_euclid(BLOCK as i64) as u64;
        let behind = *self.behind.get_or_insert(WAIT_FRAMES + apart);
        loop {
            let early = self.blocks.peek().ok()?.at as i64 + behind as i64 - now as i64;
            if early > BLOCK as i64 / 2 {
                return None;
            }
            let block = self.blocks.pop().ok()?;
            if early >= -(BLOCK as i64) / 2 {
                return Some(block);
            }
        }
    }

    fn missed(&mut self, now: u64) {
        let (since, count) = self.misses;
        self.misses = if now - since > MINUTE_FRAMES {
            (now, 1)
        } else {
            (since, count + 1)
        };
        if self.misses.1 < OFTEN || self.behind() >= MAX_WAIT_FRAMES {
            return;
        }
        self.misses = (now, 0);
        self.behind = Some(self.behind() + BLOCK_FRAMES);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A mix whose every sample says which frame of the card it is, begun `offset` frames after the output.
    struct Bench {
        producer: rtrb::Producer<MixBlock>,
        queue: MixQueue,
        offset: u64,
        mixed: u64,
    }

    impl Bench {
        fn new(offset: u64) -> Self {
            let (producer, queue) = MixQueue::new();
            Self {
                producer,
                queue,
                offset,
                mixed: 0,
            }
        }

        fn mix(&mut self, blocks: u64) {
            for _ in 0..blocks {
                let at = self.offset + self.mixed * BLOCK_FRAMES;
                let block = MixBlock::new(at, &[at as f32; 2 * BLOCK]);
                let _ = self.producer.push(block);
                self.mixed += 1;
            }
        }

        /// How far behind the output's block `n` the mix plays; None: it isn't there.
        fn output(&mut self, n: u64) -> Option<u64> {
            let now = n * BLOCK_FRAMES;
            self.queue
                .take(now)
                .map(|block| now - block.sound[0] as u64)
        }
    }

    #[test]
    fn plays_every_block_as_late_as_the_first_whatever_came_late() {
        for offset in [0, 1, 200, 479, 480 * 7 + 13] {
            let mut bench = Bench::new(offset);
            let mut heard = Vec::new();
            for n in 0..2_000u64 {
                // Now and then the mix stands still for up to 200 ms, then catches up at once.
                let stalled = (n % 400) > 350 && (n % 400) < 351 + n / 100;
                let there = (n * BLOCK_FRAMES).saturating_sub(offset) / BLOCK_FRAMES;
                if !stalled && there > bench.mixed {
                    bench.mix(there - bench.mixed);
                }
                heard.extend(bench.output(n));
            }
            assert!(heard.len() > 1_900, "{} blocks", heard.len());
            assert!(
                heard.iter().all(|behind| *behind == bench.queue.behind()),
                "begun {offset} frames later, it plays {:?} behind",
                heard.iter().collect::<std::collections::BTreeSet<_>>()
            );
            assert!((WAIT_FRAMES..WAIT_FRAMES + BLOCK_FRAMES).contains(&bench.queue.behind()));
        }
    }

    #[test]
    fn a_card_with_large_lumps_gets_the_time_it_takes() {
        let mut bench = Bench::new(0);
        let (mut missed_late, lump) = (0, 7);
        for n in 0..12_000u64 {
            // The output is through a lump before the mix has begun it.
            if n % lump == 0 {
                bench.mix(lump);
            }
            let ahead = n + lump;
            if bench.output(ahead).is_none() && n > 6_000 {
                missed_late += 1;
            }
        }
        assert_eq!(missed_late, 0);
        assert!(bench.queue.behind() <= MAX_WAIT_FRAMES);
    }
}
