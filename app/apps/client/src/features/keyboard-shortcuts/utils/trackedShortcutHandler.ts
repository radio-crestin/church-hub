import type { ShortcutHandler } from '@tauri-apps/plugin-global-shortcut'

import { trackEvent } from '~/features/analytics'
import {
  getCurrentFeature,
  getCurrentRoute,
} from '~/features/analytics/utils/currentRoute'

/**
 * The handler of a key that works from any program: each press is also sent
 * as `shortcut_used` with scope `system`, like the in-app keys.
 */
export function trackedShortcutHandler(
  shortcut: string,
  handler: ShortcutHandler,
): ShortcutHandler {
  return (event) => {
    if (event.state === 'Pressed') {
      trackEvent('shortcut_used', {
        shortcut,
        scope: 'system',
        feature: getCurrentFeature(),
        route: getCurrentRoute(),
      })
    }
    handler(event)
  }
}
