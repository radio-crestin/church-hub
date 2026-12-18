import { MIXER_LIMITS } from '../constants'
import type { HostFxKind, MixerFamily } from '../types'

/** The Add slot form: `source` is "bus:5" or "fx:2"; `returnTo` "aux", "fxreturn:2" or a channel number. */
export interface SlotForm {
  kind: HostFxKind
  name: string
  source: string
  returnTo: string
  stereo: boolean
  channel: number
}

/** A send from bus 1 that comes back in stereo on the last pair (an X Air's aux return). */
export function defaultSlotForm(family: MixerFamily): SlotForm {
  const limits = MIXER_LIMITS[family]
  return {
    kind: 'send',
    name: '',
    source: 'bus:1',
    returnTo: limits.aux ? 'aux' : String(limits.channels - 1),
    stereo: true,
    channel: 1,
  }
}
