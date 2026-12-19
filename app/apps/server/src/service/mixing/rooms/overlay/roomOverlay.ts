import { bassOverlay } from './bassOverlay'
import type {
  BassMap,
  OverlayAcoustics,
  OverlayKind,
  RoomOverlay,
} from './overlayTypes'
import { reflectionsOverlay } from './reflectionsOverlay'
import { reverbOverlay } from './reverbOverlay'
import type { Room, Speaker } from '../types'

export interface OverlayOptions {
  /** reflections: whose (default: the first speaker with any). */
  speaker?: Speaker
  /** bass: a mode's index, or the spread (default). */
  bassMap: BassMap
  /** reverb: the octave band's index (0 = 125 Hz … 5 = 4 kHz). */
  band: number
}

/** What an acoustic view draws over the room from its predicted acoustics; undefined when it has nothing to draw. */
export function roomOverlay(
  room: Room,
  acoustics: OverlayAcoustics,
  kind: Exclude<OverlayKind, 'none'>,
  options: OverlayOptions,
): RoomOverlay | undefined {
  if (kind === 'reflections') {
    return reflectionsOverlay(room, acoustics, options.speaker)
  }
  if (kind === 'bass') return bassOverlay(room, acoustics, options.bassMap)
  return reverbOverlay(room, acoustics, options.band)
}
