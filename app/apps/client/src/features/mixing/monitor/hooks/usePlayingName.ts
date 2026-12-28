import { useTranslation } from 'react-i18next'

import type { MonitorPlayerControls } from './useMonitorPlayer'
import { usePlayingMixerId } from '../../mixers/virtual/hooks/usePlayingMixerId'
import { useVirtualMixerName } from '../../mixers/virtual/hooks/useVirtualMixerName'

/** What this device hears now, as Listen's list names it; `mixName`: what the virtual mixer's whole mix is called there, else its mixer's name. Undefined while it hears nothing. */
export function usePlayingName(
  { state }: MonitorPlayerControls,
  mixName?: string,
): string | undefined {
  const { t } = useTranslation('mixing')
  const mixerName = useVirtualMixerName(usePlayingMixerId())
  if (state.kind !== 'playing') return undefined
  switch (state.mixKey) {
    case 'main':
      return t('monitor.hall')
    case 'broadcast':
      return mixName ?? mixerName ?? t('monitor.virtualMixer')
    case 'solo':
      return t('monitor.soloRow')
    default:
      return state.label
  }
}
