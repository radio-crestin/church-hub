import i18n from 'i18next'

import publicAppEN from '~/i18n/locales/en/publicApp.json'
import publicAppRO from '~/i18n/locales/ro/publicApp.json'

/**
 * The web app's public pages' texts, for their song list and song view:
 * the app's own translations leave that namespace out (i18n/config.ts).
 */
export function registerPublicAppTexts(): void {
  i18n.addResourceBundle('en', 'publicApp', publicAppEN, true, false)
  i18n.addResourceBundle('ro', 'publicApp', publicAppRO, true, false)
}
