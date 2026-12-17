// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import { getRtaFrequencies } from '../../device/rta-state.js';

/**
 * A four-bar worship loop at 120 bpm, as an analyser of each instrument would
 * see it: power per analyser band (1 is the instrument at its loudest).
 * Pitched sources are harmonics, drums are noise that decays after each hit,
 * so a spectrogram of the practice console shows notes, partials and beats
 * as a real one does.
 */

const FREQUENCIES = getRtaFrequencies(100);
const LOG_MIN = Math.log2(FREQUENCIES[0]!);
/** One analyser band, in octaves. */
const BAND = (Math.log2(FREQUENCIES.at(-1)!) - LOG_MIN) / (FREQUENCIES.length - 1);

const BEAT_S = 0.5;
/** Each bar's chord (MIDI notes): G, Em, C, D. */
const CHORDS = [[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57]];
/** The melody, a note a beat over the four bars; null is a breath. */
const MELODY = [67, 69, 71, 71, 67, 66, 64, null, 64, 67, 69, 72, 71, 69, 67, null];

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const decay = (seconds: number, tau: number) => Math.exp(-seconds / tau);
const bell = (f: number, center: number, octaves: number) => 1 / (1 + (Math.log2(f / center) / octaves) ** 2);
/** A band of noise falls away faster than a bell: no hiss far from where it lives. */
const hump = (f: number, center: number, octaves: number) => Math.exp(-0.5 * (Math.log2(f / center) / octaves) ** 2);

type Power = number[];

/** A pure partial: its power lands on the band it falls in, shared with the next one when between them. */
function partial(power: Power, f: number, amp: number): void {
  if (f < 20 || f > 20000 || amp <= 0) return;
  const at = (Math.log2(f) - LOG_MIN) / BAND;
  const low = Math.floor(at);
  const share = at - low;
  if (low >= 0 && low < power.length) power[low]! += amp * (1 - share);
  if (low + 1 >= 0 && low + 1 < power.length) power[low + 1]! += amp * share;
}

/** A harmonic tone: partials at f0, 2·f0, … falling `tilt` dB an octave, shaped by `shape(f)`. */
function tone(power: Power, f0: number, amp: number, tilt: number, shape: (f: number) => number = () => 1): void {
  for (let k = 1; k * f0 < 18000; k++) {
    partial(power, k * f0, amp * 10 ** ((-tilt * Math.log2(k)) / 10) * shape(k * f0));
  }
}

/** Noise around `center`, a fresh draw each frame as a real analyser's bands flicker. */
function noise(power: Power, center: number, octaves: number, amp: number): void {
  if (amp <= 0) return;
  FREQUENCIES.forEach((f, i) => {
    power[i]! += amp * hump(f, center, octaves) * (0.4 + Math.random() * 1.2);
  });
}

/** Where `t` falls: the beat count, the seconds since it, and the beat within the loop. */
function clock(t: number) {
  const beats = t / BEAT_S;
  const beat = Math.floor(beats);
  return { beat, since: (beats - beat) * BEAT_S, step: ((beat % 16) + 16) % 16 };
}

function kick(power: Power, t: number): void {
  const { since, step } = clock(t);
  if (step % 2 !== 0) return;
  const hit = decay(since, 0.14);
  partial(power, 48 * (1 + decay(since, 0.025)), hit);
  partial(power, 96 * (1 + decay(since, 0.025)), hit * 0.3);
  noise(power, 70, 0.7, hit * 0.3);
  noise(power, 3500, 0.8, decay(since, 0.02) * 0.04);
}

function snare(power: Power, t: number): void {
  const { since, step } = clock(t);
  if (step % 2 !== 1) return;
  const hit = decay(since, 0.13);
  partial(power, 190, hit * 0.5);
  noise(power, 250, 0.6, hit * 0.4);
  noise(power, 4500, 1.6, decay(since, 0.18) * 0.12);
}

function hats(power: Power, t: number): void {
  const eighth = t / (BEAT_S / 2);
  const since = (eighth - Math.floor(eighth)) * (BEAT_S / 2);
  noise(power, 9000, 0.9, decay(since, Math.floor(eighth) % 8 === 7 ? 0.2 : 0.04) * 0.25);
}

function toms(power: Power, t: number, pitch: number): void {
  const { since, step } = clock(t);
  if (step !== 15) return;
  const hit = decay(since, 0.22);
  partial(power, pitch * (1 + 0.2 * decay(since, 0.05)), hit);
  noise(power, pitch * 1.6, 0.8, hit * 0.2);
}

function crash(power: Power, t: number): void {
  const { since, step } = clock(t);
  if (step === 0) noise(power, 6000, 1.5, decay(since, 1.2) * 0.2);
}

function bass(power: Power, t: number): void {
  const { step } = clock(t);
  const root = hz(CHORDS[Math.floor(step / 4)]![0]! - 24);
  const eighth = t / (BEAT_S / 2);
  const env = 0.35 + 0.65 * decay((eighth - Math.floor(eighth)) * (BEAT_S / 2), 0.2);
  tone(power, root * (step % 4 === 3 ? 1.5 : 1), env, 7);
}

/** The bar's chord: strummed on each beat, or held from the bar's start. */
function chord(power: Power, t: number, octave: number, tau: number, tilt: number, strum: boolean): void {
  const { step, since } = clock(t);
  const fromBar = (step % 4) * BEAT_S + since;
  const env = 0.3 + 0.7 * decay(strum ? since : fromBar, tau);
  for (const note of CHORDS[Math.floor(step / 4)]!) tone(power, hz(note + octave), env / 3, tilt);
  if (strum) noise(power, 3000, 1.2, decay(since, 0.03) * 0.03);
}

/** A singer: the melody's harmonics through the voice's formants, a breath between phrases, and an s now and then. */
function voice(power: Power, t: number, interval: number, amp: number): void {
  const { since, step } = clock(t);
  const note = MELODY[step];
  if (note === null || note === undefined) {
    noise(power, 1500, 1.2, 0.0004 * amp);
    return;
  }
  const vibrato = 1 + 0.012 * Math.sin(t * 2 * Math.PI * 5.5) * Math.min(1, since * 4);
  const formants = (f: number) => 0.05 + bell(f, 500, 0.6) + 0.6 * bell(f, 1500, 0.5) + 0.7 * bell(f, 2900, 0.4);
  const env = Math.min(1, since / 0.04) * (0.75 + 0.25 * decay(since, 0.3));
  tone(power, hz(note + interval) * vibrato, env * amp, 8, formants);
  noise(power, 1200, 1.2, env * amp * 0.0003);
  if (step % 4 === 0 && since < 0.09) noise(power, 7500, 0.6, amp * 0.25);
}

function click(power: Power, t: number): void {
  const { since, step } = clock(t);
  const env = decay(since, 0.02);
  partial(power, step % 4 === 0 ? 2000 : 1500, env);
  partial(power, step % 4 === 0 ? 4000 : 3000, env * 0.3);
}

/** A whole band, as the main mix, a bus or an unnamed source hears it. */
function band(power: Power, t: number): void {
  const parts: Array<[(p: Power) => void, number]> = [
    [(p) => kick(p, t), 0.3], [(p) => snare(p, t), 0.12], [(p) => hats(p, t), 0.04], [(p) => bass(p, t), 0.25],
    [(p) => chord(p, t, 0, 1.5, 9, false), 0.08], [(p) => chord(p, t, 12, 0.4, 7, true), 0.05], [(p) => voice(p, t, 0, 1), 0.4],
  ];
  for (const [play, gain] of parts) {
    const part = new Array<number>(power.length).fill(0);
    play(part);
    part.forEach((value, i) => { power[i]! += value * gain; });
  }
}

/** What a strip named `name` plays at time `t` (s): power per analyser band. Whole words only: "John" is no overhead, "Custom" no tom. */
export function instrumentPower(name: string, t: number): number[] {
  const n = name.toLowerCase();
  const power = new Array<number>(FREQUENCIES.length).fill(0);
  if (/\b(kick|bd)\b/.test(n)) kick(power, t);
  else if (/\b(snare|sd)\b/.test(n)) snare(power, t);
  else if (/\btoms?\b/.test(n)) toms(power, t, /\b2\b/.test(n) ? 110 : 150);
  else if (/\b(hi-?)?hats?\b/.test(n)) hats(power, t);
  else if (/\b(oh|cym|cymbals?|overheads?)\b/.test(n)) {
    hats(power, t);
    crash(power, t);
    snare(power, t);
  } else if (/\bbass\b/.test(n)) bass(power, t);
  else if (/\b(gtr|guitars?)\b/.test(n)) chord(power, t, 12, 0.4, 7, true);
  else if (/\b(keys?|piano|organ)\b/.test(n)) chord(power, t, 0, 1.5, 9, false);
  else if (/\b(bvs?|choir)\b/.test(n)) voice(power, t, /\b2\b/.test(n) ? -5 : -8, 0.7);
  else if (/\b(vox|voice|vocals?|preach\w*|speech|mic)\b/.test(n)) voice(power, t, 0, 1);
  else if (/\bclick\b/.test(n)) click(power, t);
  else band(power, t);
  return power;
}
