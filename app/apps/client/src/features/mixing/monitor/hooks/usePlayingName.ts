import { useTranslation } from 'react-i18next'

import { useIsOnStream } from './useIsOnStream'
import type { MonitorPlayerControls } from './useMonitorPlayer'
import { usePlayingMixerId } from '../../mixers/virtual/hooks/usePlayingMixerId'
import { useVirtualMixerName } from '../../mixers/virtual/hooks/useVirtualMixerName'

/** What this device hears now, by the name its row has in Listen; undefined while it hears nothing. */
export function usePlayingName({
  state,
}: MonitorPlayerControls): string | undefined {
  const { t } = useTranslation('mixing')
  const mixerId = usePlayingMixerId()
  const mixerName = useVirtualMixerName(mixerId)
  const isStream = useIsOnStream(mixerId)
  if (state.kind !== 'playing') return undefined
  switch (state.mixKey) {
    case 'main':
      return t('monitor.hall')
    case 'broadcast':
      return isStream
        ? t('monitor.stream')
        : (mixerName ?? t('monitor.virtualMixer'))
    case 'solo':
      return t('monitor.soloRow')
    default:
      return state.label
  }
}
