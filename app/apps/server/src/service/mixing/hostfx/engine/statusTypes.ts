import type { HostedStatus } from '../plugins/types'

/** An effect of a slot as it runs (`fx.status`). */
export interface EngineEffectStatus {
  id: string
  effect: string
  bypass: boolean
  /** Samples of lookahead. */
  latency: number
  /** Percent of each buffer's time: smoothed, and the worst since the last read. */
  cpu: number
  cpuPeak: number
  meters: Record<string, number>
  hosted?: HostedStatus
  /** The installed plug-in wasn't found by a scan: the effect waits for it. */
  notInstalled?: boolean
}

export interface EngineSlotStatus {
  id: string
  /** On the audio thread. */
  active: boolean
  problem: string | null
  /** The chain's latency, samples. */
  latency: number
  peakIn: number
  peakOut: number
  effects: EngineEffectStatus[]
}

/** The engine, its device and every slot (`fx.status`). */
export interface EngineStatus {
  state: 'stopped' | 'starting' | 'running' | 'error'
  message: string | null
  device: {
    id: string
    sampleRate: number
    bufferFrames: number
  } | null
  slots: EngineSlotStatus[]
}
