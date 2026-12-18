/** A built-in effect's parameter, as the engine describes it (`fx.effects`). */
export interface EffectParam {
  id: string
  name: string
  min: number
  max: number
  default: number
  /** "dB", "ms", "%", "Hz", "s", "BPM" or "". */
  unit: string
  /** A stepped parameter's values by name: `min` is the first. */
  choices?: string[]
  /** Written by the effect (gain reduction): read only. */
  meter?: boolean
  help?: string
}

/** Values for a use ("Lead vocal"): the parameters it leaves out go to their defaults. */
export interface EffectPreset {
  name: string
  description: string
  values: [string, number][]
}

/** A built-in effect of the Host FX engine. */
export interface BuiltInEffect {
  id: string
  name: string
  /** "reverb", "delay", "dynamics", "color", "eq", "modulation", "voice" or "utility" (the engine's own, never offered). */
  category: string
  description: string
  /** Situations it suits ("lead vocal", "ballad"): what a search matches. */
  tags?: string[]
  /** How to use it live. */
  notes?: string
  /** Where it comes from and its licence. */
  source?: string
  params: EffectParam[]
  presets: EffectPreset[]
}
