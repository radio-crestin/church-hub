/** One of a sound input's own inputs, as a channel would take it. */
export interface MixerInputChannel {
  /** Which of the card's inputs, 1-based. */
  source: number
  name: string
  /** −1 for a left side, 1 for a right one, 0 for sound of its own. */
  pan: number
}

/** What a virtual mixer can take in (mixer_inputs): a sound input of this computer, or the connected console over USB. */
export interface MixerInput {
  kind: 'console' | 'microphone' | 'line' | 'card'
  /** Null for the console. */
  device: { id: string; name: string } | null
  name: string
  channels: MixerInputChannel[]
  /** The input the computer itself uses. */
  isDefault: boolean
  /** It couldn't be opened to listen to it: another program has it, or Church Hub may not use microphones. */
  failed?: true
}

/** An input chosen for a mixer: which card (`console`, or a sound input's id), and one of its inputs (all when left out). */
export interface ChosenInput {
  device: string
  input?: number
}

/** The inputs chosen so far: each sound input's key with its own inputs' numbers. */
export type InputSelection = Record<string, number[]>

/** A window that sets up a virtual mixer: its sound inputs, where it plays, its profiles, or its name and removing it. */
export type VirtualMixerDialog = 'inputs' | 'output' | 'profiles' | 'settings'
