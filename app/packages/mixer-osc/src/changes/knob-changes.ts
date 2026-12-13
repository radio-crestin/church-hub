// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// Ported from osc-mcp src/changes/mixer-watcher.ts (ae2f93ec): its knob changes, with the log writes handed to
// the caller.
import { sameValue } from '../scene/scene-diff.js';

/** How soon after a knob starts moving its change is saved, and how often while it keeps moving. */
export const WRITE_MS = 400;
/** A knob moved again this soon after its last move, by nobody else in between, continues the same change. */
export const KNOB_MS = 10_000;

/** One knob's change, from its first move to its last. The same object is saved again as it moves on. */
export interface KnobChange {
  address: string;
  from: string | number | null;
  to: string | number;
  lastAt: number;
}

interface Knob extends KnobChange {
  saved: { to: string | number; at: number } | null;
  writeTimer?: ReturnType<typeof setTimeout>;
  endTimer?: ReturnType<typeof setTimeout>;
}

/**
 * Turns a mixer's stream of reports into changes: a knob turned by hand is one change, saved WRITE_MS after the
 * move starts and saved again (the same object) as it goes on. Turning the same knob again within KNOB_MS
 * continues that change, from its first value to the last.
 */
export class KnobChanges {
  private knobs = new Map<string, Knob>();

  constructor(
    private readonly save: (change: KnobChange) => void,
    private readonly now: () => number = Date.now,
  ) {}

  /** A change someone else made: the parameter's value before and after. */
  reported(address: string, from: string | number | null, to: string | number): void {
    let knob = this.knobs.get(address);
    if (!knob) {
      knob = { address, from, to, lastAt: this.now(), saved: null };
      this.knobs.set(address, knob);
    }
    knob.to = to;
    knob.lastAt = this.now();
    const moving = knob;
    moving.writeTimer ??= setTimeout(() => { moving.writeTimer = undefined; this.store(moving); }, WRITE_MS);
    moving.writeTimer.unref?.();
    clearTimeout(moving.endTimer);
    moving.endTimer = setTimeout(() => this.end(address), KNOB_MS);
    moving.endTimer.unref?.();
  }

  /** The knob's change is complete (this process wrote it, or it rested): its next move starts a new change. */
  end(address: string): void {
    const knob = this.knobs.get(address);
    if (!knob) return;
    this.knobs.delete(address);
    clearTimeout(knob.writeTimer);
    clearTimeout(knob.endTimer);
    this.store(knob);
  }

  /** Saves every knob still moving (the mixer is disconnecting). */
  flush(): void {
    for (const address of [...this.knobs.keys()]) this.end(address);
  }

  /** Saves the knob's change as it stands; nothing when it is already saved so, or never moved off where it started. */
  private store(knob: Knob): void {
    if (knob.saved?.to === knob.to && knob.saved.at === knob.lastAt) return;
    if (!knob.saved && sameValue(knob.from, knob.to)) return;
    this.save(knob);
    knob.saved = { to: knob.to, at: knob.lastAt };
  }
}
