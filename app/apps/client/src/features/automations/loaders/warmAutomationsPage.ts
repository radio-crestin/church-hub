import { hasPcMedia } from '~/features/app-runtime'
import { obsScenesQuery } from '~/features/livestream/hooks/useOBSScenes'
import { warmConsole } from '~/features/mixing/loaders/warmConsole'
import {
  cacheInfiniteQuery,
  cacheQuery,
} from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import i18n from '~/i18n/config'
import { signedInUserHas } from '~/provider/signedInUser'
import { automationRunsQuery } from '../hooks/useAutomationRuns'
import { automationsQuery } from '../hooks/useAutomations'

/**
 * The Automations page's first screen: its texts (not the shell's), the list
 * and what they did; and, for who may see them, the names in their sentences:
 * the mixer's channels and the scenes. All the church computer's, or the
 * demo's own.
 */
export function warmAutomationsPage(): Promise<void> {
  const texts = i18n.loadNamespaces(['automations', 'mixing'])
  if (!hasPcMedia()) return warmFirstScreen([texts])
  return warmFirstScreen([
    texts,
    cacheQuery(automationsQuery()),
    cacheInfiniteQuery(automationRunsQuery()),
    ...(signedInUserHas('settings.view')
      ? [cacheQuery(obsScenesQuery(false))]
      : []),
    ...(signedInUserHas('mixing.view') ? [warmConsole()] : []),
  ])
}
