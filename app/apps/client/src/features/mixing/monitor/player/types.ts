import type { MonitorStats } from '../types'

/** What the jitter buffer says twice a second. */
export interface JitterReport extends Omit<MonitorStats, 'delayMs'> {
  bufferMs: number
}

/** Where decoded audio goes to be played: the jitter buffer and the audio node that empties it. */
export interface MonitorOutput {
  /** The channels' samples; the output may take their buffers for itself. */
  push: (channelData: Float32Array[]) => void
  /** Drops what is held: it is stale. */
  reset: () => void
  close: () => void
  /** What the node itself adds to the delay, beyond the buffer and the device. */
  delayMs: number
}

export interface MonitorOutputOptions {
  context: AudioContext
  channels: number
  destination: AudioNode
  onReport: (report: JitterReport) => void
}
