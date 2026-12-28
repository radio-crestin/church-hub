import { VIRTUAL_MIXER } from '../../mixers/types'
import type { MixingView } from '../../types'
import {
  mixingSettingsPage,
  mixingSettingsPath,
} from '../../utils/mixingSettingsPages'

/** Where a step's `**Opens:**` place is, and its name's key: one of Mixer's tabs (`rooms`), or a page of Settings › Mixing (`settings/stage`). */
export function stepPlaceLink(place: string) {
  const [view, section] = place.split('/')
  // The stream's mix: the virtual mixer, in Mixer.
  if (view === 'stream')
    return {
      to: '/mixing' as const,
      search: { mixer: VIRTUAL_MIXER.id },
      labelKey: 'mixing:mixers.streamMix',
    }
  if (view !== 'settings')
    return {
      to: '/mixing' as const,
      search: { view: view as MixingView },
      labelKey: `mixing:tabs.names.${view}`,
    }
  const page = mixingSettingsPage(section)
  return {
    to: mixingSettingsPath(section),
    search: undefined,
    labelKey: page
      ? `mixing:settingsPages.rail.${page}`
      : 'settings:nav.items.mixing',
  }
}
