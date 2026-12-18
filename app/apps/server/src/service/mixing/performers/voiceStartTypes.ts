export interface EqMove {
  type: 'PEQ' | 'HShv' | 'LShv'
  hz: number
  gainDb: number
  q: number
  why: string
}

export interface CompStart {
  ratio: number
  attackMs: number
  releaseMs: number
  reductionDb: [number, number]
  why: string
}

/** Where one voice starts on its channel: refined by ear, solo, then in the band, then in the full mix. */
export interface VoiceStart {
  hpf: { hz: number; why: string }
  eq: EqMove[]
  comp: CompStart
  deEss: { needed: boolean; hz: [number, number]; why: string }
  gate: { needed: boolean; why: string }
  /** What else to do about this voice (mic technique, preamp gain, monitor). */
  watch: string[]
}
