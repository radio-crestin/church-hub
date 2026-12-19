import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { backgroundMediaListQuery } from '../hooks/useBackgroundMediaList'

/** The Gallery's first screen: the uploaded images and videos. */
export function warmGalleryPage(): Promise<void> {
  return warmFirstScreen([cacheQuery(backgroundMediaListQuery())])
}
