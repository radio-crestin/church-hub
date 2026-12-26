import type { GainReduction, LevelsFrame, RtaFrame, StripLevel } from '../types'
import { showNewLevels, wakeMeterLoop } from '../utils/meterLoop'

/** A level this loud is full scale: the strip clipped. */
const CLIP_DB = -0.5

const levels = new Map<string, StripLevel>()
const reduction = new Map<string, GainReduction>()
let levelsAt = 0
let rta: (RtaFrame & { at: number }) | null = null
const rtaListeners = new Set<(frame: RtaFrame) => void>()
const levelsListeners = new Set<(frame: LevelsFrame) => void>()
const clipped = new Set<string>()
const clipListeners = new Set<() => void>()

const notifyClips = () => {
  for (const listener of clipListeners) listener()
}

const loudest = (level: StripLevel) =>
  Array.isArray(level) ? Math.max(...level) : level

/**
 * Takes a meter frame from /ws (`mixing_meters`, `mixing_rta`). It lives
 * outside React: 20 frames a second must not render the app, only the
 * canvases that draw them.
 */
export function receiveMeterFrame(
  message:
    | { type: 'mixing_meters'; payload: LevelsFrame }
    | { type: 'mixing_rta'; payload: RtaFrame },
): void {
  if (message.type === 'mixing_rta') {
    rta = { ...message.payload, at: performance.now() }
    for (const listener of rtaListeners) listener(message.payload)
    wakeMeterLoop()
  } else {
    let newClip = false
    for (const [strip, level] of Object.entries(message.payload.levels)) {
      levels.set(strip, level)
      if (loudest(level) >= CLIP_DB && !clipped.has(strip)) {
        clipped.add(strip)
        newClip = true
      }
    }
    for (const [strip, gr] of Object.entries(message.payload.gr)) {
      reduction.set(strip, gr)
    }
    levelsAt = performance.now()
    for (const listener of levelsListeners) listener(message.payload)
    if (newClip) notifyClips()
    showNewLevels()
  }
}

/**
 * Frames older than this are silence: the console stopped sending them. A
 * second rides over a busy network's or computer's hiccup (a console sends 20
 * a second), so a bar never drops and jumps back mid-signal (T-298).
 */
export const STALE_MS = 1000

/** How old the newest levels are, in ms; stale levels draw as silence. */
export const levelsAge = (now: number) => now - levelsAt
export const readLevel = (strip: string) => levels.get(strip)
export const readGainReduction = (strip: string) => reduction.get(strip)
export const readRta = () => rta

/** Every analyser frame as it arrives (a spectrogram adds a column per frame); returns the unsubscribe. */
export function onRtaFrame(listener: (frame: RtaFrame) => void): () => void {
  rtaListeners.add(listener)
  return () => rtaListeners.delete(listener)
}

/** Every levels frame as it arrives (an agent's live page); returns the unsubscribe. */
export function onLevelsFrame(
  listener: (frame: LevelsFrame) => void,
): () => void {
  levelsListeners.add(listener)
  return () => levelsListeners.delete(listener)
}

export function subscribeClips(listener: () => void): () => void {
  clipListeners.add(listener)
  return () => clipListeners.delete(listener)
}

export const isClipped = (strip: string) => clipped.has(strip)

/** The operator saw it: the clip light goes out until the strip clips again. */
export function clearClip(strip: string): void {
  if (clipped.delete(strip)) notifyClips()
}
