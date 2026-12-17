// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { getRtaFrequencies } from '../../device/rta-state.js';
import { pulse, type Scene, sceneValue } from './mock-meters.js';

const FREQUENCIES = getRtaFrequencies(100);

/** A bell on a log-frequency axis: 1 at `center`, falling off over about `octaves` either side. */
const bell = (f: number, center: number, octaves: number) => 1 / (1 + (Math.log2(f / center) / octaves) ** 2);

/** The instrument's own tone in dB (0 at its loudest band), guessed from the strip's name. */
function toneOf(name: string, f: number): number {
  const n = name.toLowerCase();
  const db = (shape: number) => 30 * (shape - 1);
  if (/kick|bd/.test(n)) return db(Math.max(bell(f, 60, 0.8), 0.55 * bell(f, 3500, 0.6)));
  if (/snare|tom|sd/.test(n)) return db(Math.max(bell(f, 220, 0.9), 0.7 * bell(f, 5000, 1)));
  if (/bass/.test(n)) return db(bell(f, 90, 1.2));
  if (/oh|cym|hat/.test(n)) return db(bell(f, 8000, 1.4));
  if (/vox|voice|bv|preach|speech|mic/.test(n)) return db(Math.max(bell(f, 300, 1), 0.85 * bell(f, 2800, 1.1)));
  if (/click/.test(n)) return db(bell(f, 2000, 0.5));
  // A full mix or an instrument: pink-ish, -3 dB an octave above 100 Hz.
  return -3 * Math.max(0, Math.log2(f / 100)) - 6 * Math.max(0, Math.log2(60 / f));
}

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
function processingGain(scene: Scene, strip: string, f: number): number {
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
 * 100 bins in dB from 20 Hz to 18.7 kHz. Its tone comes from its name, its
 * loudness from its trim and the beat, so turning an EQ band visibly moves it.
 */
export function simulateRta(scene: Scene, strip: string, t: number): number[] {
  const name = String(sceneValue(scene, `/${strip}/config/name`) ?? '');
  const silent = !name || (!strip.startsWith('ch/') && sceneValue(scene, `/${strip}/mix/on`) === 'OFF');
  if (silent) return FREQUENCIES.map(() => -90);
  const trim = Number(sceneValue(scene, `/${strip}/preamp/trim`)) || 0;
  const level = -36 + pulse(t) * 16 + trim;
  return FREQUENCIES.map((f, i) => {
    const jitter = Math.sin(t * 7.3 + i * 1.7) * 1.2 + Math.sin(t * 3.1 + i * 0.9) * 0.8;
    const db = level + toneOf(name, f) + processingGain(scene, strip, f) + jitter;
    return Math.round(Math.min(0, Math.max(-90, db)) * 10) / 10;
  });
}
