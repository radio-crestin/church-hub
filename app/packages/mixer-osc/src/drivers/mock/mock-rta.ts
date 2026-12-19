// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { getRtaFrequencies } from '../../device/rta-state.js';
import { type Scene, sceneValue } from './mock-meters.js';
import type { Ring } from './mock-feedback.js';
import { instrumentPower } from './mock-music.js';

const FREQUENCIES = getRtaFrequencies(100);

/** One EQ band's gain at `f` in dB, close enough to the console's curve to read the same on an RTA. */
function bandGain(type: string, fc: number, g: number, q: number, f: number): number {
  const octaves = Math.log2(f / fc);
  switch (type) {
    case 'LCut': return f < fc ? 12 * octaves : 0;
    case 'HCut': return f > fc ? -12 * octaves : 0;
    case 'LShv': return g / (1 + (f / fc) ** 2);
    case 'HShv': return g / (1 + (fc / f) ** 2);
    default: return g / (1 + (octaves * q * 1.4) ** 2);
  }
}

/** The strip's EQ and low cut at `f`, in dB. */
export function processingGain(scene: Scene, strip: string, f: number): number {
  const at = (path: string) => sceneValue(scene, `/${strip}/${path}`);
  let gain = 0;
  if (at('preamp/hpon') === 'ON') gain += bandGain('LCut', Number(at('preamp/hpf')) || 80, 0, 0, f);
  if (at('eq/on') !== 'ON') return gain;
  for (let band = 1; at(`eq/${band}/type`) !== undefined; band++) {
    const type = String(at(`eq/${band}/type`));
    gain += bandGain(type, Number(at(`eq/${band}/f`)) || 1000, Number(at(`eq/${band}/g`)) || 0, Number(at(`eq/${band}/q`)) || 2, f);
  }
  return gain;
}

/**
 * The practice console's analyser at time `t`: what `strip` plays after its EQ,
 * 100 bins in dB from 20 Hz to 18.7 kHz. What it plays comes from its name
 * (mock-music), its loudness from its trim, so turning an EQ band visibly moves it. `rings`: the feedback the strip
 * carries (the practice room's open mic), each a narrow peak.
 */
export function simulateRta(scene: Scene, strip: string, t: number, rings: Ring[] = []): number[] {
  const name = String(sceneValue(scene, `/${strip}/config/name`) ?? '');
  const silent = !name || (!strip.startsWith('ch/') && sceneValue(scene, `/${strip}/mix/on`) === 'OFF');
  if (silent) return FREQUENCIES.map(() => -90);
  const trim = Number(sceneValue(scene, `/${strip}/preamp/trim`)) || 0;
  const power = instrumentPower(name, t);
  return FREQUENCIES.map((f, i) => {
    // The preamp's hiss, about 70 dB under the signal, flickering as a real floor does.
    const floor = 1e-7 * (0.5 + Math.random());
    const ringing = rings.reduce((sum, ring) => sum + 10 ** ((ring.db - 120 * Math.abs(Math.log2(f / ring.hz))) / 10), 0);
    const db = 10 * Math.log10(10 ** ((-16 + trim + 10 * Math.log10(power[i]! + floor) + processingGain(scene, strip, f)) / 10) + ringing);
    return Math.round(Math.min(0, Math.max(-90, db)) * 10) / 10;
  });
}
