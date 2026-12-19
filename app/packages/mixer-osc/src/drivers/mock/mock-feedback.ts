// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { type Scene, sceneValue } from './mock-meters.js';
import { processingGain } from './mock-rta.js';

/** A frequency where the room's loop rings once its gain (dB, through the console and back) reaches `ringsAtDb`. */
export interface Resonance {
  hz: number;
  ringsAtDb: number;
}

/** One way the open mic comes back into itself: a speaker the console feeds, and the resonances in front of it. */
interface LoopPath {
  output: string;
  /** The channel's send to it; absent: the channel's fader into the main mix. */
  send?: string;
  resonances: Resonance[];
}

/** The practice room's open mic: the demo band's Lead Vox. */
export const PRACTICE_MIC = 'ch/13';

/**
 * Lead Vox hears its wedge (Mon Vox, bus 1, a pre-fader send) and, much further off, the mains. At the demo's levels
 * nothing rings; raising the wedge's fader rings 2500 Hz first (at about +1 dB), then 630 (+3), 4000 (+4.5) and
 * 1600 Hz (+6), as a wedge before a vocal mic does; the channel's EQ is in the loop too. The mains ring only far above the usual mix.
 */
const PATHS: LoopPath[] = [
  {
    output: 'bus/01',
    send: 'mix/01',
    resonances: [
      { hz: 2500, ringsAtDb: 1 },
      { hz: 630, ringsAtDb: 1 },
      { hz: 4000, ringsAtDb: 3 },
      { hz: 1600, ringsAtDb: 4.5 },
    ],
  },
  {
    output: 'main/st',
    resonances: [
      { hz: 250, ringsAtDb: 6 },
      { hz: 3150, ringsAtDb: 9 },
    ],
  },
];

/** The mic's own floor at a ring's frequency, dBFS: a steady ring is this much plus 1/(1-g). */
const FLOOR_DB = -58;
/** Under this loop gain a resonance adds nothing. */
const AUDIBLE_LOOP_DB = -12;
/** How far above the floor a runaway starts, dB. */
const RUNAWAY_START_DB = 25;

/** A ring the mic hears now: its frequency and level, dBFS. */
export interface Ring {
  hz: number;
  db: number;
}

const isOn = (scene: Scene, address: string) => sceneValue(scene, address) === 'ON';
const db = (scene: Scene, address: string) => Number(sceneValue(scene, address)) || -90;

/**
 * The practice room's feedback: below unity a steady ring, 1/(1-g) up to where a runaway starts; at unity and above it grows every moment until it
 * clips, and stops the moment the gain comes back down or a notch takes it. Its state is the runaways only: two calls
 * a moment apart (the meters' and the analyser's) see the same room.
 */
export class MockFeedbackLoop {
  private readonly runaway = new Map<string, number>();
  private lastMs: number | null = null;

  /** What the open mic hears ringing at `nowMs`. */
  rings(scene: Scene, nowMs: number): Ring[] {
    const dt = this.lastMs === null ? 0 : Math.max(0, nowMs - this.lastMs) / 1000;
    this.lastMs = nowMs;
    const rings: Ring[] = [];
    for (const path of PATHS) {
      for (const resonance of path.resonances) {
        const key = `${path.output}@${resonance.hz}`;
        const loopDb = this.loopGain(scene, path, resonance.hz) - resonance.ringsAtDb;
        const height = this.height(key, loopDb, dt);
        if (height > 0) rings.push({ hz: resonance.hz, db: Math.min(0, FLOOR_DB + height) });
      }
    }
    return rings;
  }

  /** Through the mic's preamp, channel EQ and send (or fader), the output's fader and EQ, at `hz`; -90 when any is off. */
  private loopGain(scene: Scene, path: LoopPath, hz: number): number {
    const mic = `/${PRACTICE_MIC}`;
    const out = `/${path.output}`;
    const into = path.send
      ? isOn(scene, `${mic}/${path.send}/on`) ? db(scene, `${mic}/${path.send}/level`) : -90
      : isOn(scene, `${mic}/mix/st`) ? db(scene, `${mic}/mix/fader`) : -90;
    if (!isOn(scene, `${mic}/mix/on`) || !isOn(scene, `${out}/mix/on`)) return -90;
    return (Number(sceneValue(scene, `${mic}/preamp/trim`)) || 0) + processingGain(scene, PRACTICE_MIC, hz)
      + into + db(scene, `${out}/mix/fader`) + processingGain(scene, path.output, hz);
  }

  private height(key: string, loopDb: number, dt: number): number {
    if (loopDb < 0) {
      this.runaway.delete(key);
      if (loopDb < AUDIBLE_LOOP_DB) return 0;
      // A loop just under unity rings long but no louder than a runaway starts: no jump either side of it.
      return Math.min(RUNAWAY_START_DB, -20 * Math.log10(1 - 10 ** (loopDb / 20)));
    }
    const grown = (this.runaway.get(key) ?? RUNAWAY_START_DB) + (12 + 8 * loopDb) * dt;
    this.runaway.set(key, grown);
    return grown;
  }
}

/** Levels added as powers, dB. */
export function powerSumDb(levels: number[]): number {
  return 10 * Math.log10(levels.reduce((sum, level) => sum + 10 ** (level / 10), 0));
}
