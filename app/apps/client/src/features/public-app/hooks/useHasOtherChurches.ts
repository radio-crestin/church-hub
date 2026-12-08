import { useSwitcherChurches } from './useSwitcherChurches'
import { pageChurch } from '../service/pageChurch'

/**
 * Whether there is a church to switch to besides the one open: one of the
 * account's, or one this browser keeps. Without one, the sidebar shows the
 * church as a plain header and "Add a church" moves to the account menu.
 */
export function useHasOtherChurches(): boolean {
  const currentId = pageChurch()?.churchId ?? null
  const { churches } = useSwitcherChurches('', true)
  return churches.some((church) => church.churchId !== currentId)
}
