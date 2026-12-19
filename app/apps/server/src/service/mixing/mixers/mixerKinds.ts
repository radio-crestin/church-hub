import type { MixerKind } from './types'

/** Every MixerKind, for schemas and checks that read one from text. */
export const MIXER_KINDS = [
  'console',
  'virtual',
] as const satisfies readonly MixerKind[]
