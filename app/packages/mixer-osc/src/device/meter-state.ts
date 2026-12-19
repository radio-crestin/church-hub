// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
/**
 * Stores current meter values (no history).
 * Updated in real-time by the driver's meter subscription.
 */

export interface MeterSample {
  /** dB value (-inf to 0) */
  db: number;
  /** Linear 0.0-1.0 */
  linear: number;
}

export interface MeterSnapshot {
  timestamp: number;
  banks: Record<string, MeterBankData>;
}

export interface MeterBankData {
  name: string;
  channels: Array<{ label: string; category: string; sample: MeterSample }>;
}

export type MeterListener = (bankAddress: string, data: MeterBankData) => void;

export class MeterState {
  private banks = new Map<string, MeterBankData>();
  private lastUpdate = 0;
  private listeners = new Set<MeterListener>();

  update(bankAddress: string, data: MeterBankData): void {
    this.banks.set(bankAddress, data);
    this.lastUpdate = Date.now();
    for (const listener of this.listeners) listener(bankAddress, data);
  }

  /** Every bank as it arrives (a reader between two of them would miss a short peak); returns the unsubscribe. */
  onUpdate(listener: MeterListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Forgets one bank (it stopped streaming). */
  delete(bankAddress: string): void {
    this.banks.delete(bankAddress);
  }

  getBank(bankAddress: string): MeterBankData | undefined {
    return this.banks.get(bankAddress);
  }

  getAll(): MeterSnapshot {
    const banks: Record<string, MeterBankData> = {};
    for (const [addr, data] of this.banks) {
      banks[addr] = data;
    }
    return { timestamp: this.lastUpdate, banks };
  }

  /** Update individual channels within a bank (creates bank if needed). */
  upsertChannels(bankAddress: string, bankName: string, channels: MeterBankData['channels']): void {
    let bank = this.banks.get(bankAddress);
    if (!bank) {
      bank = { name: bankName, channels: [] };
      this.banks.set(bankAddress, bank);
    }
    for (const newCh of channels) {
      const existing = bank.channels.find((c) => c.label === newCh.label);
      if (existing) {
        existing.sample = newCh.sample;
        existing.category = newCh.category;
      } else {
        bank.channels.push({ ...newCh });
      }
    }
    this.lastUpdate = Date.now();
  }

  getChannel(label: string): MeterSample | undefined {
    for (const bank of this.banks.values()) {
      const ch = bank.channels.find((c) => c.label === label);
      if (ch) return ch.sample;
    }
    return undefined;
  }

  getByCategory(category: string): Array<{ label: string; sample: MeterSample }> {
    const results: Array<{ label: string; sample: MeterSample }> = [];
    for (const bank of this.banks.values()) {
      for (const ch of bank.channels) {
        if (ch.category === category) {
          results.push({ label: ch.label, sample: ch.sample });
        }
      }
    }
    return results;
  }

  get age(): number {
    return this.lastUpdate === 0 ? Infinity : Date.now() - this.lastUpdate;
  }

  clear(): void {
    this.banks.clear();
    this.lastUpdate = 0;
  }
}
