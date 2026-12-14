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
