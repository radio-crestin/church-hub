/** Where the landing page lives and everything it links to, in one place. */
export const SITE_URL = 'https://hub.radiocrestin.ro'

/** The folder of the hashed assets: never /assets/, the web app's. */
export const ASSETS_DIR = 'landing'

export const GITHUB_REPO = 'radio-crestin/church-hub'
export const GITHUB_URL = `https://github.com/${GITHUB_REPO}`
export const RELEASES_URL = `${GITHUB_URL}/releases`
export const PRIVACY_URL = `${GITHUB_URL}/blob/main/docs/privacy-policy.md`
export const ISSUES_URL = `${GITHUB_URL}/issues`

/**
 * The web app's sign-in and church finder, on the same host. Church pages
 * live at /<slug>; their slugs always have a hyphen, so /login never clashes.
 */
export const SIGN_IN_URL = '/login'

/** The web app's home for a browser that already has a church (never `/`, the landing page). */
export const DASHBOARD_URL = '/present'
/** The web app's demo, which the hero frames (docs/landing-demo.md). */
export const DEMO_URL = '/demo'

export const LOCALES = ['ro', 'en'] as const
export type Locale = (typeof LOCALES)[number]

/** Romanian is the page at `/`; English at `/en/`. */
export function pagePath(locale: Locale) {
  return locale === 'ro' ? '/' : `/${locale}/`
}

export function pageUrl(locale: Locale) {
  return `${SITE_URL}${pagePath(locale)}`
}

/** localStorage key of the language a visitor chose with the switch. */
export const LOCALE_CHOICE_KEY = 'church-hub-landing-locale'
