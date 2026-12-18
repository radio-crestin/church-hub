// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { MeterBankData } from '../../device/meter-state.js';
import { getSceneSchema } from '../../scene/scene-schema.js';
import { scnTokenToHuman } from '../../scene/scn-format.js';
import type { MeterBankDef } from '../x32/x32-meters.js';

export type Scene = Map<string, string[]>;

/** A parameter's value in a scene, in human units (dB, Hz, 'ON'); undefined when the scene lacks it. */
export function sceneValue(scene: Scene, address: string): string | number | undefined {
  const schema = getSceneSchema('x32');
  const located = schema.locate(address);
  const meta = schema.meta(address);
  if (!located || !meta) return undefined;
  const token = scene.get(located.node)?.[located.index];
  return token === undefined ? undefined : scnTokenToHuman(token, meta);
}

/**
 * How loud a playing source is at time `t` (s): 0 to about 1.1, a few beats a
 * second, never quiet for long. A trim of +18 dB reaches full scale at 0.55 or
 * more, which comes at least every 3.1 s (a slower swell left 7.7 s lulls).
 */
export function pulse(t: number): number {
  return Math.max(0, Math.sin(t * 2.3) * 0.5 + Math.sin(t * 5.1) * 0.3 + Math.sin(t * 0.7) * 0.15 + 0.15);
}

/** The strip a meter label belongs to: `gate/ch/01` → `ch/01`, `main/st/L` → `main/st`. */
function meterStrip(label: string): string {
  return label.replace(/^(gate|comp)\//, '').replace(/\/[LR]$/, '');
}

/**
 * Plausible moving levels: a named, unmuted strip carries signal scaled by its
 * fader (inputs: by their trim, so a trim pushed up clips), and its gate and
 * compressor turn it down a little on each beat.
 */
function simulatedLevel(scene: Scene, label: string, category: string, t: number, ringing: Map<string, number>): number {
  const strip = meterStrip(label);
  const ring = ringing.get(strip);
  const hasName = (scene.get(`/${strip}/config`)?.[0] ?? '""') !== '""';
  const on = sceneValue(scene, `/${strip}/mix/on`) === 'ON';
  const reduces = category === 'gate' || category === 'compressor';
  if (!hasName || (category !== 'input' && !on)) return reduces ? 0 : -90;
  const beat = pulse(t);
  if (reduces) return -Math.round(beat * 8 * 10) / 10;
  const trim = Number(sceneValue(scene, `/${strip}/preamp/trim`)) || 0;
  const fader = Math.max(-60, Number(sceneValue(scene, `/${strip}/mix/fader`)) || -60);
  const gain = category === 'input' ? trim : Math.min(0, fader) * 0.6;
  const level = -30 + beat * 22 + gain;
  const heard = ring === undefined ? level : 10 * Math.log10(10 ** (level / 10) + 10 ** (ring / 10));
  return Math.min(0, Math.max(-90, heard));
}

/** Every bank of the practice console at time `t`, like an X32 would send them; `ringing`: strips carrying feedback, its level in dBFS. */
export function simulateBanks(
  scene: Scene, banks: MeterBankDef[], t: number, ringing: Map<string, number> = new Map(),
): Array<[string, MeterBankData]> {
  return banks.map((bank) => [
    bank.address,
    {
      name: bank.name,
      channels: bank.channels.map(({ label, category }, i) => {
        const db = simulatedLevel(scene, label, category, t + i * 0.37, ringing);
        return { label, category, sample: { db, linear: Math.pow(10, db / 20) } };
      }),
    },
  ]);
}
