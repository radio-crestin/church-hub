import { useTranslation } from 'react-i18next'

import { useOpenMixer } from './useOpenMixer'
import { useMixingConsole } from '../../hooks/useMixingConsole'
import { consoleTitle } from '../../utils/consoleTitle'
import { mixerName } from '../virtual/utils/mixerName'

/** The name of the mixer open now; undefined with none. */
export function useOpenMixerName(): string | undefined {
  const { t } = useTranslation('mixing')
  const { status } = useMixingConsole()
  const { mixer } = useOpenMixer()
  if (mixer) return mixerName(mixer, t)
  return status?.console ? consoleTitle(status.console, t) : undefined
}
