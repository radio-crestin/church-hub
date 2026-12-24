import type { SoundOffset } from '../types'

/** The offset that keeps a sound where the camera test put it, with its delay as it is now. */
export function heldOffset(sound: SoundOffset, delayMs: number | null): number {
  const then = sound.delayMs ?? null
  if (then === null || delayMs === null) return Math.round(sound.offsetMs)
  return Math.round(sound.offsetMs - (delayMs - then))
}
