import { mixingSettingsPath } from './mixingSettingsPages'
import type { StripTab } from './stripTabs'
import { VIRTUAL_MIXER } from '../mixers/types'
import type { MixerDialog } from '../types'

/** Settings › Mixing › Devices › the mixer in use: what its outs carry, its preferences. */
const CONNECTED_MIXER = {
  to: '/settings/mixing/devices/$mixerId',
  params: { mixerId: 'connected' },
} as const

const mixer = (search: {
  mixer?: string
  strips?: StripTab
  dialog?: MixerDialog
}) => ({ to: '/mixing', search }) as const

/** Routing & FX's parts, up to v0.1.119. */
const ROUTING_FX_PARTS = {
  routing: CONNECTED_MIXER,
  preferences: CONNECTED_MIXER,
  effects: mixer({ strips: 'effects' }),
  snapshots: mixer({ dialog: 'snapshots' }),
  meters: mixer({ dialog: 'meters' }),
} as const

/**
 * Where an address from up to v0.1.119 leads now: Mixing had more pages than
 * its four tabs. Undefined for one that is still a page of its own.
 */
export function formerMixingPlace(search: string) {
  const asked = new URLSearchParams(search)
  const part = asked.get('part')
  if (part === 'preferences') return CONNECTED_MIXER
  switch (asked.get('view')) {
    case 'settings':
      return { to: mixingSettingsPath(asked.get('section') ?? undefined) }
    case 'service':
      return { to: '/automations' } as const
    case 'stream':
      return mixer({ mixer: VIRTUAL_MIXER.id })
    case 'console':
      return part && part in ROUTING_FX_PARTS
        ? ROUTING_FX_PARTS[part as keyof typeof ROUTING_FX_PARTS]
        : CONNECTED_MIXER
    default:
      return undefined
  }
}
