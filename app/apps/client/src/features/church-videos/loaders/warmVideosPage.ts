import { cacheInfiniteQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { churchVideosQuery } from '../hooks/useChurchVideos'

/** Videos' first screen: its texts (not the shell's), the secret page and the newest videos. */
export function warmVideosPage(): Promise<void> {
  return warmFirstScreen([
    i18n.loadNamespaces('videos'),
    cacheInfiniteQuery(churchVideosQuery()),
  ])
}
