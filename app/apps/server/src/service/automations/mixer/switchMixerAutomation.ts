import { mixerAutomationsChanged } from './mixerAutomationsChanged'
import { readMixerAutomation } from './store/readMixerAutomations'
import { upsertMixerAutomation } from './store/upsertMixerAutomation'

/** Turns one on or off; the mixer follows at once when its scene or song is on now. */
export function switchMixerAutomation(id: number, enabled: boolean): void {
  const automation = readMixerAutomation(id)
  if (!automation || automation.enabled === enabled) return
  upsertMixerAutomation({ ...automation, enabled }, id)
  mixerAutomationsChanged()
}
