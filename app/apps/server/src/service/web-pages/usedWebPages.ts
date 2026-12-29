import type { WebPageConfig } from './types'
import { getSetting, upsertSetting } from '../settings'

const SETTING = 'web_pages_used'
const KEPT = 8

/** The web pages used last on this computer, the newest first. */
export function getUsedWebPages(): WebPageConfig[] {
  const stored = getSetting('app_settings', SETTING)?.value
  return stored ? (JSON.parse(stored) as WebPageConfig[]) : []
}

function save(pages: WebPageConfig[]) {
  upsertSetting('app_settings', {
    key: SETTING,
    value: JSON.stringify(pages.slice(0, KEPT)),
  })
}

export function rememberWebPage(page: WebPageConfig) {
  save([page, ...getUsedWebPages().filter(({ url }) => url !== page.url)])
}

export function forgetWebPage(url: string) {
  save(getUsedWebPages().filter((page) => page.url !== url))
}
