import { SITE_URL } from '../../../../../landing/src/site'
import { landingDownloadsHref } from '../../app-install/utils/landingDownloadsHref'

/** The website's list of every installer, in the app's language. */
export function downloadPageUrl(language: string): string {
  return `${SITE_URL}${landingDownloadsHref(language)}`
}
