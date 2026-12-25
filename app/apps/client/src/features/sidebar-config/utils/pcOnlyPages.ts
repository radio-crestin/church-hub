import { isPhoneWithoutPc } from '~/features/app-runtime/service/appRuntime'
import { BUILTIN_ITEMS } from '../constants'
import type { BuiltInItemDefinition, BuiltInMenuItemId } from '../types'

const isPcOnly = ({ pcOnly }: BuiltInItemDefinition) =>
  pcOnly === 'phone' ? isPhoneWithoutPc() : pcOnly

/** The built-in page at `pathname` that runs on the church computer, if any. */
export function pcOnlyPageAt(pathname: string): BuiltInMenuItemId | undefined {
  return Object.values(BUILTIN_ITEMS).find(
    (page) =>
      isPcOnly(page) &&
      (pathname === page.to || pathname.startsWith(`${page.to}/`)),
  )?.id
}
