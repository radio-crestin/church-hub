import { getAppRuntime } from '~/features/app-runtime/service/appRuntime'
import type { BuiltInMenuItemId } from '~/features/sidebar-config/types'

/**
 * The church computer's pages the demo simulates on its own server: Mixing
 * on the demo mixer, Music and Live stream on stand-ins (no OBS; the
 * hymns play in the page).
 */
const SIMULATED_PAGES = new Set<BuiltInMenuItemId>([
  'automations',
  'mixing',
  'music',
  'livestream',
])

/** Whether this is the demo (web or phone) and it runs this page itself. */
export function isSimulatedInDemo(pageId: BuiltInMenuItemId): boolean {
  return getAppRuntime() === 'demo' && SIMULATED_PAGES.has(pageId)
}
