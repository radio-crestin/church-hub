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

/**
 * A send from bus 1 that comes back in stereo on the last pair no slot
 * uses yet (an X Air's aux return while it is free).
 */
export function defaultSlotForm(
  family: MixerFamily,
  usedChannels: number[],
): SlotForm {
  const limits = MIXER_LIMITS[family]
  const pairs = Array.from(
    { length: limits.channels / 2 },
    (_, i) => limits.channels - 1 - 2 * i,
  )
  const free = pairs.find(
    (n) => !usedChannels.includes(n) && !usedChannels.includes(n + 1),
  )
  const returnTo =
    limits.aux && !usedChannels.includes(0)
      ? 'aux'
      : String(free ?? limits.channels - 1)
  return {
    kind: 'send',
    name: '',
    source: 'bus:1',
    returnTo,
    stereo: true,
    channel: 1,
  }
}
