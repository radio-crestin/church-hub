import type { LaneSettings } from '../types'

/** A lane that isn't heard: muted, or another one is soloed and it isn't. */
export function isLaneDimmed(lane: LaneSettings, anySolo: boolean): boolean {
  return lane.mute || (anySolo && !lane.solo)
}
