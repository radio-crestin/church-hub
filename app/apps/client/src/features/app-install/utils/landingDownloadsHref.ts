import { landingLocale } from './landingLocale'
import { pagePath } from '../../../../../landing/src/site'

/** The landing page's list of every system's installer, in the app's language. */
export function landingDownloadsHref(language: string): string {
  return `${pagePath(landingLocale(language))}#download`
}
