import { useAccessLinks } from '~/features/access-links'
import { useSharedScreens } from '~/features/shared-screens'
import { useShareKinds } from './useShareKinds'

/** How many shared links work now, of the kinds this user may see. */
export function useLinkCount(): number {
  const kinds = useShareKinds()
  const screens = useSharedScreens({ enabled: kinds.includes('screen') })
  const access = useAccessLinks({ enabled: kinds.includes('access') })
  return (screens.links.data?.length ?? 0) + (access.links.data?.length ?? 0)
}
