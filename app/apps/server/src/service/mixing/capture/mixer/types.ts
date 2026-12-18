import type { MixParamValue } from '../../types'

/** One value configuring a mic input writes, and why. */
export interface MicInputStep {
  address: string
  value: MixParamValue
  purpose: string
}

/** What configuring a mic input writes: its channel, the USB channel the computer records it on, and the steps. */
export interface MicInputPlan {
  input: number
  channel: number
  /** The channel the computer sees on the console's USB audio device (1-based). */
  usbChannel: number
  steps: MicInputStep[]
  notes: string[]
}
