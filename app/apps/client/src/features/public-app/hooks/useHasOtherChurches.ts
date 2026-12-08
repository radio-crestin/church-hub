import { useSwitcherChurches } from './useSwitcherChurches'
import { rememberedAccountChurches } from '../service/accountChurches'
import { pageChurch } from '../service/pageChurch'

/**
 * Whether there is a church to switch to besides the one open: one this
 * browser keeps, or one of the account's (as last listed, or as the
 * switcher's query has it). No call to the backend: the app starts on
 * none. Without one, the sidebar shows the church as a plain header and
 * "Add a church" moves to the account menu.
 */
export function useHasOtherChurches(): boolean {
  const currentId = pageChurch()?.churchId
  const { churches } = useSwitcherChurches('', false)
  const ids = new Set([
    ...churches.map((church) => church.churchId),
    ...rememberedAccountChurches(),
  ])
  if (currentId) ids.delete(currentId)
  return ids.size > 0
}
