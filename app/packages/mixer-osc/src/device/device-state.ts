// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterValue } from './device-driver.js';

export class DeviceState {
  private cache = new Map<string, ParameterValue>();

  get(address: string): ParameterValue | undefined {
    return this.cache.get(address);
  }

  set(address: string, value: ParameterValue): void {
    this.cache.set(address, value);
  }

  getAll(): ParameterValue[] {
    return Array.from(this.cache.values());
  }

  getBySection(section: string): ParameterValue[] {
    const results: ParameterValue[] = [];
    for (const pv of this.cache.values()) {
      if (pv.address.startsWith('/' + section)) {
        results.push(pv);
      }
    }
    return results;
  }

  has(address: string): boolean {
    return this.cache.has(address);
  }

  clear(): void {
    this.cache.clear();
  }

  get size(): number {
    return this.cache.size;
  }
}
