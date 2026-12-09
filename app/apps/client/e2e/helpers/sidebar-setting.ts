import { type APIRequestContext, expect } from '@playwright/test'

/**
 * Reads and writes the sidebar configuration (app_settings), so a spec can add
 * a custom page and put the sidebar back afterwards.
 */

const SIDEBAR_SETTING = '/api/settings/app_settings/sidebar_configuration'

export async function readSidebar(api: APIRequestContext): Promise<string> {
  const response = await api.get(SIDEBAR_SETTING)
  expect(response.ok()).toBe(true)
  return (await response.json()).data.value as string
}

export async function writeSidebar(
  api: APIRequestContext,
  value: string,
): Promise<void> {
  const response = await api.post('/api/settings/app_settings', {
    data: { key: 'sidebar_configuration', value },
  })
  expect(response.ok()).toBe(true)
}

/**
 * The sidebar configuration with `page` at its end, in place of any page
 * with its id (one an interrupted run left behind in the test database).
 */
export function withPage(sidebar: string, page: { id: string }): string {
  const config = JSON.parse(sidebar) as { items: { id?: string }[] }
  config.items = [...config.items.filter(({ id }) => id !== page.id), page]
  return JSON.stringify(config)
}

/** A custom page that opens inside the app. */
export function inAppPage(id: string, title: string, url: string) {
  return {
    id,
    type: 'custom',
    title,
    url,
    iconName: 'Globe',
    useIframeEmbedding: false,
    order: 99,
    isVisible: true,
    settings: {
      shortcuts: [],
      focusSearchOnNavigate: false,
      focusSearchShortcuts: [],
      nativeWindow: {
        openInNativeWindow: false,
        autoOpenOnStartup: false,
        forceNativeWindow: false,
      },
    },
    iconSource: 'icon',
  }
}
