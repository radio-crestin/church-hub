// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { FakeXr18Client } from './fake-xr18.js';
import type { OscArg } from '../osc/osc-types.js';

const pad2 = (n: number) => String(n).padStart(2, '0');
const SLOTS = 64;
/** A full recall: one + per section, as a snapshot saved with nothing kept safe. */
// X AIR Edit's recall scope: one + (recalled) or - (kept safe) per section, 59 of them.
const FULL_SCOPE = '+'.repeat(59);

interface Slot {
  name: string;
  scope: string;
  scene: Map<string, string[]>;
}

/**
 * The XR18's 64 snapshot slots (`/-snap`): save keeps the live scene in a slot, load puts it back and marks it the
 * last loaded (`/-snap/index`, `/-snap/name`), delete empties it; `/-snap/NN/name` and `scope` answer and take a
 * new value (a scope only on a saved slot). `handle` answers what it knows and returns false for any other address.
 */
export class Xr18Snapshots {
  private slots = new Map<number, Slot>();
  private names = new Map<number, string>();
  private index = 0;
  private loadedName = '';

  constructor(private readonly mixer: FakeXr18Client) {}

  handle(address: string, args: OscArg[], reply: (args: OscArg[]) => void): boolean {
    const n = Number(args[0]);
    switch (address) {
      case '/-snap/index':
        if (args.length === 0) reply([this.index]);
        return true;
      case '/-snap/name':
        if (args.length === 0) reply([this.loadedName]);
        return true;
      case '/-snap/save':
        if (n >= 1 && n <= SLOTS) this.save(n);
        return true;
      case '/-snap/load':
        if (this.slots.has(n)) this.load(n);
        return true;
      case '/-snap/delete':
        this.slots.delete(n);
        this.names.delete(n);
        return true;
    }
    const field = /^\/-snap\/(\d\d)\/(name|scope)$/.exec(address);
    if (!field) return false;
    const slot = Number(field[1]);
    if (field[2] === 'scope') {
      const saved = this.slots.get(slot);
      if (args.length === 0) reply([saved?.scope ?? '']);
      else if (saved) saved.scope = String(args[0]);
      return true;
    }
    if (args.length === 0) reply([this.names.get(slot) ?? '']);
    else this.names.set(slot, String(args[0]));
    return true;
  }

  private save(n: number): void {
    const scene = new Map([...this.mixer.scene].map(([node, values]) => [node, [...values]]));
    const name = this.names.get(n) || this.loadedName || `Snapshot ${pad2(n)}`;
    this.slots.set(n, { name, scope: FULL_SCOPE, scene });
    this.names.set(n, name);
  }

  private load(n: number): void {
    const slot = this.slots.get(n)!;
    for (const [node, values] of slot.scene) this.mixer.scene.set(node, [...values]);
    this.index = n;
    this.loadedName = this.names.get(n) ?? slot.name;
  }
}
