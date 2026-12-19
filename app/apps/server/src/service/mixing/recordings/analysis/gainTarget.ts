import type { GainRole } from './gainTypes'

/** AI Mixing's default target for a source's loud parts (99th percentile of 100 ms peaks). */
const SOURCE_TARGET: [number, number] = [-18, -12]
/** Mastered playback and a click: hotter. */
const LINE_TARGET: [number, number] = [-12, -6]

/** The dBFS range a role's loud parts should land in. */
export function gainTarget(role: GainRole): [number, number] {
  return role === 'source' ? SOURCE_TARGET : LINE_TARGET
}
