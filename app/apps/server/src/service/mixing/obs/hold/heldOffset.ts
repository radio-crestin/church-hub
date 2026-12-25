import type { SoundOffset } from '../types'

/** A change of the offset is a small seam in the sound: smaller ones than this wait. A video frame is 33 ms. */
export const STEP_MS = 8

/** The offset that keeps a sound where the camera test put it, with its delay as it is now. */
export function heldOffset(sound: SoundOffset, delayMs: number | null): number {
  const then = sound.delayMs ?? null
  if (then === null || delayMs === null) return Math.round(sound.offsetMs)
  return Math.round(sound.offsetMs - (delayMs - then))
}
