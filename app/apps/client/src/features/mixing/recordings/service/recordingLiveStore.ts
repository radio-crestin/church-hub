import { showNewLevels, wakeMeterLoop } from '../../meters/utils/meterLoop'
import type { RecordingLiveFrame } from '../types'

/** A level this loud is full scale: the track clipped. */
const CLIP_DB = -0.5

type Live<K extends RecordingLiveFrame['kind']> = Extract<
  RecordingLiveFrame,
  { kind: K }
> & { at: number }

let recording: Live<'recording'> | null = null
let playback: Live<'playback'> | null = null
const clipped = new Set<number>()
const clipListeners = new Set<() => void>()
const dropListeners = new Set<() => void>()

const notifyClips = () => {
  for (const listener of clipListeners) listener()
}

/**
 * Takes a `mixing_recording_live` frame from /ws (about ten a second). It
 * lives outside React: only the canvases and the clocks that show it redraw.
 */
export function receiveRecordingLive(frame: RecordingLiveFrame): void {
  const at = performance.now()
  if (frame.kind === 'playback') {
    playback = { ...frame, at }
    wakeMeterLoop()
  } else {
    if (recording?.id !== frame.id) clipped.clear()
    const dropped = recording?.id === frame.id ? recording.droppedFrames : 0
    recording = { ...frame, at }
    if (frame.droppedFrames !== dropped) {
      for (const listener of dropListeners) listener()
    }
    let newClip = false
    frame.levels.forEach((level, i) => {
      if (level >= CLIP_DB && !clipped.has(i + 1)) {
        clipped.add(i + 1)
        newClip = true
      }
    })
    if (newClip) notifyClips()
    showNewLevels()
  }
}

export const readRecordingLive = () => recording
export const readPlaybackLive = () => playback

/** The frames a running recording lost so far (0 when it isn't the one live). */
export const readDroppedFrames = (id: string) =>
  recording?.id === id ? recording.droppedFrames : 0

export function subscribeDroppedFrames(listener: () => void): () => void {
  dropListeners.add(listener)
  return () => dropListeners.delete(listener)
}

/** A track (1-based) reached full scale since its clip light was last cleared. */
export const isTrackClipped = (track: number) => clipped.has(track)

export function subscribeTrackClips(listener: () => void): () => void {
  clipListeners.add(listener)
  return () => clipListeners.delete(listener)
}

/** The operator saw it: the clip light goes out until the track clips again. */
export function clearTrackClip(track: number): void {
  if (clipped.delete(track)) notifyClips()
}
