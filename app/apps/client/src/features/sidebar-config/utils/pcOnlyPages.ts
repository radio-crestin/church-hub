import { BUILTIN_ITEMS } from '../constants'
import type { BuiltInMenuItemId } from '../types'

const PC_ONLY_PAGES = Object.values(BUILTIN_ITEMS).filter(
  (definition) => definition.pcOnly,
)

/** The built-in page at `pathname` that runs on the church computer, if any. */
export function pcOnlyPageAt(pathname: string): BuiltInMenuItemId | undefined {
  return PC_ONLY_PAGES.find(
    ({ to }) => pathname === to || pathname.startsWith(`${to}/`),
  )?.id
}

/** The church computer's pages the demo runs on stand-ins (no sound, no OBS). */
const SIMULATED_IN_DEMO: BuiltInMenuItemId[] = ['music', 'livestream']

export function simulatedInDemo(pageId: BuiltInMenuItemId): boolean {
  return SIMULATED_IN_DEMO.includes(pageId)
}
