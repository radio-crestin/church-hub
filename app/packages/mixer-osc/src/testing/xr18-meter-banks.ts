// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.

/**
 * What an emulated XR18's meter banks read at a moment: levels that move smoothly (each strip swells and falls on
 * its own slow cycle, with a little flicker), gain reduction where a channel is loud, and an analyser whose bands
 * follow the measured strip's level, with one resonance gliding across them. Values are in dBFS (the blob carries
 * them × 256).
 */
export interface MeterScene {
  /** Whether channel 1-16 carries a signal: named and switched on. */
  live(ch: number): boolean
  /** A level set from outside (`/-emu/level`), by /meters/1 index. */
  override(index: number): number | undefined
  /** The RTA source's index (/-stat/rta/source: 0-15 the channels). */
  rtaSource(): number
}

const NOISE_DB = -90
/** A live channel's middle level, and how far it swells either way. */
const LIVE_DB = -30
const SWING_DB = 9
/** A channel's compressor starts turning it down above this level. */
const COMP_DB = -26
const RTA_BANDS = 100

const noise = () => NOISE_DB + Math.random() * 3

/** A live channel's level at `t` seconds: its own slow cycle (2.3-4.6 s), and a flicker of ±1 dB. */
function liveLevel(ch: number, t: number): number {
  const period = 2.3 + (ch % 5) * 0.55
  return (
    LIVE_DB +
    SWING_DB * Math.sin((2 * Math.PI * t) / period + ch) +
    (Math.random() * 2 - 1)
  )
}

/** /meters/1: 16 channels, aux and FX returns 1-4 as L/R pairs, buses 1-6, FX sends 1-4, main L/R, monitor L/R. */
export function levelsBank(scene: MeterScene, t: number): number[] {
  const out: number[] = []
  for (let ch = 1; ch <= 16; ch++)
    out.push(scene.live(ch) ? liveLevel(ch, t) : noise())
  const loudest = Math.max(...out)
  while (out.length < 36) out.push(noise())
  // The main mix carries the loudest channel, a little lower.
  out.push(loudest - 3, loudest - 3, noise(), noise())
  for (let i = 0; i < out.length; i++) out[i] = scene.override(i) ?? out[i]!
  return out
}

/** /meters/6: gate reduction of channels 1-16, their compressors', the buses' 1-6, the main's (0 or less). */
export function reductionBank(levels: number[]): number[] {
  const comp = levels
    .slice(0, 16)
    .map((db) => Math.min(0, -(db - COMP_DB) * 0.6))
  return [...new Array(16).fill(0), ...comp, ...new Array(7).fill(0)]
}

/** /meters/4: 100 bands, 20 Hz to 18.7 kHz, a pink slope at the source's level with a resonance gliding over 8 s. */
export function rtaBank(levels: number[], source: number, t: number): number[] {
  const level = levels[source] ?? NOISE_DB
  const ring = 20 + 60 * (0.5 + 0.5 * Math.sin((2 * Math.PI * t) / 8))
  return Array.from({ length: RTA_BANDS }, (_, band) => {
    const slope = -band * 0.12
    const resonance = 10 * Math.exp(-(((band - ring) / 3) ** 2))
    return Math.max(
      -120,
      level + 6 + slope + resonance + (Math.random() * 3 - 1.5),
    )
  })
}

/** /meters/0: the eight meters of one strip (its input, the gate's and compressor's reduction, its output). */
export function stripBank(levels: number[], strip: number): number[] {
  const db = levels[strip] ?? NOISE_DB
  const comp = reductionBank(levels)[16 + strip] ?? 0
  return [db, db, 0, comp, db + comp, db + comp, db + comp, db + comp]
}

/** /meters/2: the inputs, 16 channels and the aux pair, then 18 USB returns (resting). */
export const inputsBank = (levels: number[]): number[] => [
  ...levels.slice(0, 18),
  ...quietBank(18),
]

/**
 * /meters/5: the outputs, as the X AIR OSC document lists them: aux outs 1-6 (the buses), main L/R, 16 Ultranet
 * and 18 USB sends (the channels as their default sources, the last two resting), phones L/R (the monitor).
 */
export const outputsBank = (levels: number[]): number[] => [
  ...levels.slice(26, 32),
  levels[36]!,
  levels[37]!,
  ...levels.slice(0, 16),
  ...levels.slice(0, 16),
  ...quietBank(2),
  levels[38]!,
  levels[39]!,
]

/** /meters/7: the automixer's gain on channels 1-16: 0 dB, as no automix group runs. */
export const automixBank = (): number[] => new Array(16).fill(0)

/** /meters/8: DCAs 1-4, here as channels 1-4 read. */
export const dcaBank = (levels: number[]): number[] => levels.slice(0, 4)

/** How many values the banks the emulator has no model of carry: noise, so an editor's meters rest. */
export const QUIET_BANK_SIZES: Record<string, number> = {
  '/meters/3': 56,
  '/meters/9': 32,
}

export const quietBank = (size: number) => Array.from({ length: size }, noise)
