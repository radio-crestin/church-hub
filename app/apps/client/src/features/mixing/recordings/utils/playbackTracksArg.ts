import type { LaneSettings } from '../types'

/** The player's lanes as playback_start's and playback_update's `tracks`. */
export function playbackTracksArg(lanes: Record<number, LaneSettings>) {
  return Object.entries(lanes).map(([index, lane]) => ({
    index: Number(index),
    ...lane,
  }))
}
