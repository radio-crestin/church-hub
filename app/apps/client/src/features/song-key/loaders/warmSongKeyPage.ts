import { cacheInfiniteQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { presentedSongsQuery } from '../hooks/usePresentedSongs'

/** Song keys' first screen: the songs shown lately. */
export function warmSongKeyPage(): Promise<void> {
  return warmFirstScreen([cacheInfiniteQuery(presentedSongsQuery())])
}
