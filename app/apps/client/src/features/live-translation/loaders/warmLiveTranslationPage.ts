import { hasChurchPc } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import {
  audioDevicesQuery,
  liveTranslationSettingsQuery,
  streamLinkQuery,
} from '../hooks/liveTranslationQueries'

/** Live translation's first screen: its texts (not the shell's), settings, sound cards and listener link. */
export function warmLiveTranslationPage(): Promise<void> {
  const computerData = hasChurchPc()
    ? [
        cacheQuery(liveTranslationSettingsQuery()),
        cacheQuery(audioDevicesQuery()),
        cacheQuery(streamLinkQuery()),
      ]
    : []
  return warmFirstScreen([
    i18n.loadNamespaces('liveTranslation'),
    ...computerData,
  ])
}
