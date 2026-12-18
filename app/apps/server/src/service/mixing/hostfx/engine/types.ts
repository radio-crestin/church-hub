/** One `fx.*` action and its arguments, as the audio daemon takes it on stdin. */
export interface EngineRequest {
  id: number
  action: string
  args: unknown
}

/** The daemon's answer to a request, or an id-less event (meters, slot state, a plug-in crash). */
export type EngineLine =
  | { id: number; result: unknown }
  | { id: number; error: string }
  | { event: unknown }

/** The engine's view of a slot: its USB channels and its effects. */
export interface EngineSlot {
  id: string
  name: string
  kind: 'send' | 'insert'
  inputs: number[]
  outputs: number[]
  passthrough: number[]
  chain: unknown[]
}

/** A latency ping's answer (the engine's PingResult). */
export interface EnginePing {
  roundTrip: {
    samples: number
    ms: number
    sampleRate: number
    bufferSize: number
  }
  confidence: number
  inverted: boolean
  pluginLatency: number
  /** What the slot delays its signal by in all: the loop plus the effects' own latency. */
  totalMs: number
}
