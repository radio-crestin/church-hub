// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
// Which strip each /-stat/solosw/NN switch solos, per console model. The phones output carries the solo bus, so a
// solo loop (the phones cabled back into two inputs, see docs/tasks/solo-listen-loop.md) lets the agent hear any
// strip: set its switch, record the loop channels' USB sends, put the switches back.
//
// X-Air: the numbers come from the XR18 OSC reference (`-stat/solosw/01..54`, value index 0-53), checked on an XR18
// (firmware 1.26, OSC-057) through a solo listen loop: 01-16 the channels, 17 the aux return, 18-21 the FX returns,
// 22-39 USB return 1-18 itself (the computer's playback channel, heard even when no channel plays it), 40-45 the
// buses, 46-49 the FX sends, 50 Main LR, 51-54 the DCAs. 22-39 have no strip of their own, so no address.
//
// X32: from the X32 OSC reference (`-stat/solosw/01..80`). The X32 catalogue had no solosw at all.
//
// WING: every strip has its own `$solo`; the switches are numbered here in the order the WING numbers its strips
// (`/$ctl/$stat/selidx` 1-76: channels, auxes, buses, mains, matrices), the DCAs after them.
import { pad2 } from './x32/x32-constants.js';

/** Matches ConsoleModel in src/console-setup/types.ts; the drivers stay free of that import. */
export type SoloModel = 'xair' | 'x32' | 'wing';

export type SoloStripKind = 'channel' | 'aux' | 'fxreturn' | 'usb' | 'bus' | 'fxsend' | 'matrix' | 'main' | 'extramain' | 'mono' | 'dca';

/** A strip a solo switch solos. `number` is left out for the single strips (main, mono). */
export interface SoloStrip {
  kind: SoloStripKind;
  number?: number;
}

export interface SoloSwitch {
  /** 1-based switch number: the address is /-stat/solosw/<pad2>. */
  sw: number;
  strip: SoloStrip;
  /** The strip's OSC path, e.g. "/ch/05", "/bus/4". Absent when the switch has no strip on this model. */
  address?: string;
  /** "Ch 5", "Bus 4", "Main LR": the description reads "Solo <label>". */
  label: string;
}

type Block = { kind: SoloStripKind; from: number; count: number; address?: (n: number) => string; label: (n: number) => string };

const ch2 = (n: number) => `/ch/${pad2(n)}`;

const XAIR_BLOCKS: Block[] = [
  { kind: 'channel', from: 1, count: 16, address: ch2, label: (n) => `Ch ${n}` },
  { kind: 'aux', from: 17, count: 1, address: () => '/rtn/aux', label: () => 'Aux return' },
  { kind: 'fxreturn', from: 18, count: 4, address: (n) => `/rtn/${n}`, label: (n) => `FX return ${n}` },
  // 22-39 solo USB return 1-18 itself, before any channel plays it (checked on an XR18): no strip, so no address.
  { kind: 'usb', from: 22, count: 18, label: (n) => `USB ${n}` },
  { kind: 'bus', from: 40, count: 6, address: (n) => `/bus/${n}`, label: (n) => `Bus ${n}` },
  { kind: 'fxsend', from: 46, count: 4, address: (n) => `/fxsend/${n}`, label: (n) => `FX send ${n}` },
  { kind: 'main', from: 50, count: 1, address: () => '/lr', label: () => 'Main LR' },
  { kind: 'dca', from: 51, count: 4, address: (n) => `/dca/${n}`, label: (n) => `DCA ${n}` },
];

const X32_BLOCKS: Block[] = [
  { kind: 'channel', from: 1, count: 32, address: ch2, label: (n) => `Ch ${n}` },
  { kind: 'aux', from: 33, count: 8, address: (n) => `/auxin/${pad2(n)}`, label: (n) => `Aux in ${n}` },
  { kind: 'fxreturn', from: 41, count: 8, address: (n) => `/fxrtn/${pad2(n)}`, label: (n) => `FX return ${n}` },
  { kind: 'bus', from: 49, count: 16, address: (n) => `/bus/${pad2(n)}`, label: (n) => `Bus ${n}` },
  { kind: 'matrix', from: 65, count: 6, address: (n) => `/mtx/${pad2(n)}`, label: (n) => `Matrix ${n}` },
  { kind: 'main', from: 71, count: 1, address: () => '/main/st', label: () => 'Main LR' },
  { kind: 'mono', from: 72, count: 1, address: () => '/main/m', label: () => 'Mono/Center' },
  { kind: 'dca', from: 73, count: 8, address: (n) => `/dca/${n}`, label: (n) => `DCA ${n}` },
];

const WING_BLOCKS: Block[] = [
  { kind: 'channel', from: 1, count: 40, address: ch2, label: (n) => `Ch ${n}` },
  { kind: 'aux', from: 41, count: 8, address: (n) => `/auxin/${pad2(n)}`, label: (n) => `Aux ${n}` },
  { kind: 'bus', from: 49, count: 16, address: (n) => `/bus/${pad2(n)}`, label: (n) => `Bus ${n}` },
  { kind: 'main', from: 65, count: 1, address: () => '/main/1', label: () => 'Main 1' },
  { kind: 'extramain', from: 66, count: 3, address: (n) => `/main/${n + 1}`, label: (n) => `Main ${n + 1}` },
  { kind: 'matrix', from: 69, count: 8, address: (n) => `/mtx/${pad2(n)}`, label: (n) => `Matrix ${n}` },
  { kind: 'dca', from: 77, count: 16, address: (n) => `/dca/${n}`, label: (n) => `DCA ${n}` },
];

const BLOCKS: Record<SoloModel, Block[]> = { xair: XAIR_BLOCKS, x32: X32_BLOCKS, wing: WING_BLOCKS };

/** How many switches the model has: X-Air 54, X32 80, WING 92. */
export const SOLO_SWITCH_COUNT: Record<SoloModel, number> = { xair: 54, x32: 80, wing: 92 };

function build(model: SoloModel): SoloSwitch[] {
  const table: SoloSwitch[] = [];
  for (const block of BLOCKS[model]) {
    for (let i = 0; i < block.count; i++) {
      const n = i + 1;
      const single = block.count === 1 && (block.kind === 'main' || block.kind === 'mono');
      table.push({
        sw: block.from + i,
        strip: { kind: block.kind, ...(single ? {} : { number: n }) },
        ...(block.address && { address: block.address(n) }),
        label: block.label(n),
      });
    }
  }
  return table.sort((a, b) => a.sw - b.sw);
}

const cache = new Map<SoloModel, SoloSwitch[]>();

/** The model's whole table, switch 1 first. */
export function soloSwitches(model: SoloModel): SoloSwitch[] {
  let table = cache.get(model);
  if (!table) {
    table = build(model);
    cache.set(model, table);
  }
  return table;
}

/** The strip switch `sw` solos, or undefined when the model has no such switch. */
export function soloSwitchStrip(model: SoloModel, sw: number): SoloSwitch | undefined {
  return soloSwitches(model).find((s) => s.sw === sw);
}

/** The switch that solos a strip, by kind and number ({ kind: 'channel', number: 5 } → 5 on both models). */
export function soloSwitchFor(model: SoloModel, strip: SoloStrip): number | undefined {
  return soloSwitches(model).find((s) => s.strip.kind === strip.kind && s.strip.number === strip.number)?.sw;
}

/** The switch that solos an OSC strip path ("/ch/05", "/bus/4", "/lr"). */
export function soloSwitchForAddress(model: SoloModel, address: string): number | undefined {
  const want = address.startsWith('/') ? address : `/${address}`;
  return soloSwitches(model).find((s) => s.address === want)?.sw;
}

/** `/-stat/solosw/NN` for a switch number. */
export function soloSwitchAddress(sw: number): string {
  return `/-stat/solosw/${pad2(sw)}`;
}

/** The catalogue description: "Solo Ch 5", "Solo Bus 4", "Solo Main LR". */
export function soloSwitchDescription(model: SoloModel, sw: number): string {
  const entry = soloSwitchStrip(model, sw);
  return entry ? `Solo ${entry.label}` : `Solo switch ${sw}`;
}
