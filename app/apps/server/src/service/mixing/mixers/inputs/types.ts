import type { InputDevice } from '../../broadcast/types'

/** One of a sound input's own inputs, as a channel would take it. */
export interface MixerInputChannel {
  /** Which of the card's inputs, 1-based. */
  source: number
  /** What its channel is called: the console's name for it, else the input's. */
  name: string
  /** −1 for a left side, 1 for a right one, 0 for sound of its own. */
  pan: number
}

/** What a virtual mixer can take in: a sound input of this computer, or the connected console over USB. */
export interface MixerInput {
  kind: 'console' | 'microphone' | 'line' | 'card'
  /** Null for the console: its own card, whichever it is. */
  device: InputDevice | null
  name: string
  channels: MixerInputChannel[]
  /** The input the computer itself uses. */
  isDefault: boolean
  /** It couldn't be opened to listen to it: another program has it, or this one may not use microphones. */
  failed?: true
}
