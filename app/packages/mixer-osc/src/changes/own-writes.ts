// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// Ported from osc-mcp src/changes/mixer-watcher.ts (ae2f93ec): its hints and written-value echoes, without the
// change log, the watch lease and the other processes' writes (Church Hub has one server per console).
import { sameValue } from '../scene/scene-diff.js';

/** How long after a write was announced any report of that address counts as that write's. */
export const HINT_MS = 3000;
/** Once the write is confirmed, the announcement holds only this much longer. */
const CONFIRMED_HINT_MS = 1000;
/**
 * How long after a write was confirmed an echo carrying the value it wrote still counts as that write's. A slow
 * UDP echo, or one the driver retried, can arrive well after the hint: matching the value written, and only once,
 * catches it where time alone did not.
 */
export const CONFIRM_MS = 10_000;

/**
 * Tells the mixer's echo of this process's own writes from a change made by someone else (on the console, in
 * X32-Edit or X Air Edit): announce the addresses before writing, confirm each value written, then ask `isOwn`
 * of every value the mixer reports.
 */
export class OwnWrites {
  private hints = new Map<string, number>();
  private written = new Map<string, Array<{ to: string | number; until: number }>>();

  constructor(private readonly now: () => number = Date.now) {}

  /** These addresses are about to be written: what the mixer reports of them for a moment is ours. */
  announce(addresses: string[]): void {
    const until = this.now() + HINT_MS;
    for (const address of addresses) this.hints.set(address, until);
  }

  /** The value written: its echo is ours (once) for CONFIRM_MS, and another app moving it after a second is not. */
  confirm(address: string, value: string | number): void {
    const now = this.now();
    const until = now + CONFIRMED_HINT_MS;
    this.hints.set(address, Math.min(this.hints.get(address) ?? until, until));
    const waiting = (this.written.get(address) ?? []).filter((w) => w.until >= now);
    waiting.push({ to: value, until: now + CONFIRM_MS });
    this.written.set(address, waiting);
  }

  /**
   * The mixer sets these addresses itself as it takes a write just confirmed (loading an effect resets its
   * parameters): announced with that write, they hold as ours only as long as its own address does.
   */
  settle(addresses: string[]): void {
    const until = this.now() + CONFIRMED_HINT_MS;
    for (const address of addresses) this.hints.set(address, Math.min(this.hints.get(address) ?? until, until));
  }

  /** Whether this report is the echo of a write of ours; a late echo answers for one write only. */
  isOwn(address: string, value: string | number): boolean {
    const now = this.now();
    if ((this.hints.get(address) ?? 0) >= now) return true;
    return this.takeWritten(address, value, now);
  }

  private takeWritten(address: string, value: string | number, now: number): boolean {
    const waiting = this.written.get(address);
    if (!waiting) return false;
    const index = waiting.findIndex((w) => w.until >= now && sameValue(w.to, value));
    const left = waiting.filter((w, i) => w.until >= now && i !== index);
    if (left.length > 0) this.written.set(address, left);
    else this.written.delete(address);
    return index >= 0;
  }
}
