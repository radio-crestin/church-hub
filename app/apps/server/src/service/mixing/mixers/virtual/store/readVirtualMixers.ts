import { getSetting } from '../../../../settings'
import { VIRTUAL_MIXER_ID } from '../../types'
import type { VirtualMixerSaved, VirtualMixers } from '../types'

/** This computer's virtual mixers (app_settings, never synced: their sound cards are this computer's). */
export const VIRTUAL_MIXERS_KEY = 'mixing_virtual_mixers'
/** Up to v0.1.119 there was one, with its name, console and room here once it was listed as a device. */
const LISTED_DEVICE_KEY = 'mixing_virtual_device'

/** The ready-made mixer every computer starts with, as it was set up before there could be more. */
function readyMade(): VirtualMixerSaved {
  const listed = getSetting('app_settings', LISTED_DEVICE_KEY)?.value
  return {
    name: null,
    sourceConsoleId: null,
    ...(listed && (JSON.parse(listed) as Partial<VirtualMixerSaved>)),
    id: VIRTUAL_MIXER_ID,
  }
}

/** The virtual mixers, in the order they were made; one is there from the start. */
export function readVirtualMixers(): VirtualMixers {
  const value = getSetting('app_settings', VIRTUAL_MIXERS_KEY)?.value
  if (value) return JSON.parse(value) as VirtualMixers
  return { mixers: [readyMade()], playing: VIRTUAL_MIXER_ID }
}
