import type { MixerFamily } from '../../family/mixerFamily'
import type { MixerOutputRef } from '../types'

/** A console's mix family: the practice mixer is an X32. */
export type OutputFamily = MixerFamily

/** Bus and matrix names as the console has them. */
export type NameOf = (kind: 'bus' | 'matrix', n: number) => string | undefined

/** One output a speaker can be driven from: a mix, or a socket with the mix that feeds it. */
export interface OutputOption {
  /** What room_set_speaker's output takes: the mix and, for a socket, the socket. */
  ref: MixerOutputRef
  /** "Bus 3 'Monitor L'", "Out 9 ← Bus 3 'Monitor L'". */
  label: string
  group: 'main' | 'bus' | 'matrix' | 'physical'
  /** A socket's mix, when one feeds it. */
  feeds?: string
}
