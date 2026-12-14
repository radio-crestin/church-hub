import type { BuiltInMenuItemId } from '~/features/sidebar-config/types'
import { isDemoPage } from '../demoPaths'

/** The church computer's pages the demo simulates on its own server (the demo mixer). */
const SIMULATED_PAGES = new Set<BuiltInMenuItemId>(['mixing'])

/** Whether this is the demo and it runs this church computer's page itself. */
export function isSimulatedInDemo(pageId: BuiltInMenuItemId): boolean {
  return isDemoPage() && SIMULATED_PAGES.has(pageId)
}
