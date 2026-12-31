import { GOOGLE } from './googleSearch'
import {
  closeWebPage,
  letGoOfQuickPage,
  listWebPages,
  openWebPage,
} from './openWebPages'
import type { WebPage } from './types'
import { isWebPageOnScreens } from './webPagesOnScreens'

/**
 * The page of the control room's own button, for no presentation: the one left
 * open, as it was, or a new one. While the screens show it, a new one is got
 * ready beside it.
 */
export function openQuickPage(): WebPage {
  const before = listWebPages().find(({ isQuick }) => isQuick)
  if (!before) return openWebPage(GOOGLE, null, true)
  const { id, status, url, title } = before
  if (status === 'failed') {
    closeWebPage(id)
    return openWebPage({ url, title }, null, true)
  }
  if (!isWebPageOnScreens(id)) return before
  letGoOfQuickPage(id)
  return openWebPage(GOOGLE, null, true)
}
