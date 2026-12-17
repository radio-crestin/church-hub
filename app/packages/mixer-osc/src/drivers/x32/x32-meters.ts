// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { MeterBankData, MeterSample } from '../../device/meter-state.js';
import { pad2 } from './x32-constants.js';

/**
 * X32 meter bank definitions.
 * Each bank maps to a /meters/N address and defines the channel order.
 */

export interface MeterBankDef {
  address: string;
  name: string;
  channels: Array<{ label: string; category: string }>;
}

function chLabels(prefix: string, count: number, padFn: (n: number) => string): Array<{ label: string; category: string }> {
  const cat = prefix.split('/')[0] || prefix;
  return Array.from({ length: count }, (_, i) => ({
    label: `${prefix}/${padFn(i + 1)}`,
    category: cat,
  }));
}

/** Labels for `count` strips of one kind (`ch/01`…) in one category. */
function strips(prefix: string, count: number, category: string): Array<{ label: string; category: string }> {
  return chLabels(prefix, count, pad2).map((c) => ({ ...c, category }));
}

/**
 * The X32's meter banks Mixing reads, laid out as the console sends them
 * (P. Maillot, "Unofficial X32/M32 OSC Remote Protocol", /meters; the value
 * counts match his X32 emulator, X32.c). Each bank is a blob of float32
 * levels, 0.0 to 1.0 linear; gain reduction is the gain the dynamics leave
 * (1.0: none). Trailing values a bank defines no label for are not read.
 * - /meters/0 (70): 32 channels, 8 aux ins, 8 FX returns (pre-fader), then
 *   16 buses and 6 matrices (read from /meters/2 instead).
 * - /meters/1 (96): 32 channel inputs, their 32 gate and 32 compressor
 *   gain reductions.
 * - /meters/2 (49): 16 buses, 6 matrices, main L and R, mono; then the
 *   compressor gain reduction of the 16 buses, 6 matrices, main and mono.
 */
export function getX32MeterBanks(): MeterBankDef[] {
  return [
    {
      address: '/meters/0',
      name: 'input_levels',
      channels: [...strips('ch', 32, 'input'), ...strips('auxin', 8, 'input'), ...strips('fxrtn', 8, 'input')],
    },
    {
      address: '/meters/1',
      name: 'channel_dynamics',
      channels: [
        ...strips('ch', 32, 'input'),
        ...strips('gate/ch', 32, 'gate'),
        ...strips('comp/ch', 32, 'compressor'),
      ],
    },
    {
      address: '/meters/2',
      name: 'output_levels',
      channels: [
        ...strips('bus', 16, 'bus'),
        ...strips('mtx', 6, 'matrix'),
        { label: 'main/st/L', category: 'main' },
        { label: 'main/st/R', category: 'main' },
        { label: 'main/m', category: 'main' },
        ...strips('comp/bus', 16, 'compressor'),
        ...strips('comp/mtx', 6, 'compressor'),
        { label: 'comp/main/st', category: 'compressor' },
        { label: 'comp/main/m', category: 'compressor' },
      ],
    },
  ];
}

/**
 * Parse a meter blob from the X32.
 * Format: 4-byte LE int32 (count of int16 values), then count x int16 LE values.
 */
export function parseMeterBlob(blob: Buffer): number[] {
  if (blob.length < 4) return [];

  const count = blob.readInt32LE(0);
  if (count <= 0 || count > 1000) return [];

  const values: number[] = [];
  let offset = 4;

  // Determine format: int16 (2 bytes each) or float32 (4 bytes each)
  const expectedInt16Size = 4 + count * 2;
  const paddedInt16Size = expectedInt16Size + (4 - (expectedInt16Size % 4)) % 4;

  if (blob.length >= paddedInt16Size - 3 && blob.length <= paddedInt16Size + 4) {
    // int16 format
    for (let i = 0; i < count && offset + 1 < blob.length; i++) {
      const raw = blob.readInt16LE(offset);
      offset += 2;
      values.push(Math.max(0, raw) / 32768);
    }
  } else {
    // Try float32 format
    for (let i = 0; i < count && offset + 3 < blob.length; i++) {
      const raw = blob.readFloatLE(offset);
      offset += 4;
      values.push(Math.max(0, Math.min(1, raw)));
    }
  }

  return values;
}

export function linearToDb(linear: number): number {
  if (linear <= 0.00001) return -120;
  return 20 * Math.log10(linear);
}

export function dbToLinear(db: number): number {
  if (db <= -120) return 0;
  return Math.pow(10, db / 20);
}

/**
 * Parse X-Air meter blob.
 * X-Air int16 values are already in dB (raw / 256.0), not linear like X32.
 * Returns { db, linear } pairs directly.
 */
export function parseXairMeterBlob(blob: Buffer): Array<{ db: number; linear: number }> {
  if (blob.length < 4) return [];
  const count = blob.readInt32LE(0);
  if (count <= 0 || count > 1000) return [];

  const results: Array<{ db: number; linear: number }> = [];
  let offset = 4;
  for (let i = 0; i < count && offset + 1 < blob.length; i++) {
    const raw = blob.readInt16LE(offset);
    offset += 2;
    const db = raw / 256.0;
    results.push({ db, linear: dbToLinear(db) });
  }
  return results;
}

export type MeterFormat = 'x32' | 'xair';

export function buildMeterBankData(bankDef: MeterBankDef, rawValues: number[], _format?: MeterFormat): MeterBankData {
  const channels: MeterBankData['channels'] = [];

  for (let i = 0; i < bankDef.channels.length && i < rawValues.length; i++) {
    const linear = rawValues[i]!;
    const sample: MeterSample = {
      db: linearToDb(linear),
      linear,
    };
    channels.push({
      label: bankDef.channels[i]!.label,
      category: bankDef.channels[i]!.category,
      sample,
    });
  }

  return { name: bankDef.name, channels };
}

/** Build meter bank data from pre-parsed X-Air dB values */
export function buildXairMeterBankData(bankDef: MeterBankDef, parsed: Array<{ db: number; linear: number }>): MeterBankData {
  const channels: MeterBankData['channels'] = [];

  for (let i = 0; i < bankDef.channels.length && i < parsed.length; i++) {
    channels.push({
      label: bankDef.channels[i]!.label,
      category: bankDef.channels[i]!.category,
      sample: parsed[i]!,
    });
  }

  return { name: bankDef.name, channels };
}

/** Addresses to subscribe/poll for meters */
export function getX32MeterAddresses(): string[] {
  return getX32MeterBanks().map((b) => b.address);
}
