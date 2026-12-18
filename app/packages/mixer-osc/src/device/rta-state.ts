// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
/**
 * Stores current RTA (Real-Time Analyzer) frequency bin data.
 * Updated in real-time by the driver's RTA meter subscription.
 */

export interface RtaSnapshot {
  /** dB values for each frequency bin */
  bins: number[];
  timestamp: number;
}

export class RtaState {
  private current: RtaSnapshot | null = null;
  private listeners = new Set<(snapshot: RtaSnapshot) => void>();

  update(bins: number[]): void {
    this.current = { bins, timestamp: Date.now() };
    for (const listener of this.listeners) listener(this.current);
  }

  /** Every frame as it arrives; returns the unsubscribe. */
  onUpdate(listener: (snapshot: RtaSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getCurrent(): RtaSnapshot | null {
    return this.current;
  }

  get age(): number {
    return this.current ? Date.now() - this.current.timestamp : Infinity;
  }

  clear(): void {
    this.current = null;
  }
}

/**
 * Logarithmic frequency mapping for RTA bins (20 Hz → 18,660 Hz).
 * Returns center frequency in Hz for each bin index.
 * Formula: freq[i] = 20 * (18660/20) ^ (i / (N-1))
 */
export function getRtaFrequencies(binCount: number = 100): number[] {
  const maxFreq = 18660;
  const minFreq = 20;
  return Array.from({ length: binCount }, (_, i) =>
    minFreq * Math.pow(maxFreq / minFreq, i / (binCount - 1)),
  );
}
