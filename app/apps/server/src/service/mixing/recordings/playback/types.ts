import type { PlanText } from '../../planText/planText'
import type { RoutingChange } from '../../routing/types'

export interface LoopRegion {
  startMs: number
  endMs: number
}

export interface PlaybackTrack {
  /** The recording's track number. */
  index: number
  label: string
  /** The WAV it plays. */
  file: string
  /** The console channel it plays into, through that channel's USB return. */
  channel: number
  mute: boolean
  solo: boolean
}

/** What plays through the console now. */
export interface PlaybackState {
  /** The audio process's id for it. */
  id: string
  /** The recording playing, or null for a single file. */
  recordingId: string | null
  title: string
  /** `ended`: it ran out, paused at its end with the channels still on USB, until stopped or played again. */
  status: 'playing' | 'paused' | 'ended' | 'stopped'
  positionMs: number
  durationMs: number
  sampleRate: number
  loop: LoopRegion | null
  tracks: PlaybackTrack[]
  /** The sound card it plays through, and how many outputs it has (channels 1 to that). */
  output: { deviceId: string; deviceName: string; channels: number }
  /** The channels switched to their USB returns for it (put back on stop). */
  channels: number[]
  changes: RoutingChange[]
  notes: PlanText[]
  /** Set when the stop could not switch every channel back (usb_routing_restore retries). */
  restoreError?: PlanText
  updatedAt: string
}
