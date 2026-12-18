/** One `fx.*` action and its arguments, as the audio daemon takes it on stdin. */
export interface EngineRequest {
  id: number
  action: string
  args: unknown
}

/** The daemon's answer to a request, or an id-less event (meters, slot state, a plug-in crash). */
export type EngineLine =
  | { id: number; result: unknown }
  | { id: number; error: { code: string; message: string } | string }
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
  /** From sending the burst to hearing it back, through the console and both USB directions. */
  samples: number
  ms: number
  sampleRate: number
  bufferFrames: number
  /** How sure the match is, 0-1. */
  confidence: number
  /** The burst came back upside down. */
  inverted: boolean
  /** The chain's own latency (lookahead), in samples. */
  chainLatency: number
  /** What the slot delays its signal by in all: the loop plus the chain. */
  totalMs: number
}
