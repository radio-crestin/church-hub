import { DEFAULT_BACKEND_URL } from '../backend/defaultBackendUrl'
import { churchPageUrl } from '../sync/cloud/church-profile/churchPageUrl'
import { getPublicAppUrl } from '../sync/cloud/getPublicAppUrl'

const trimmed = (url: string) => url.replace(/\/+$/, '')

/**
 * The page a song's link opens, on the public web app: under the church's
 * page (`<web app>/<slug>/song/<id>`) once the church is named, else at
 * `<web app>/song/<id>`. The service it is kept on goes along (`?s=`), as
 * in a join link, unless it is the backend church pages are read from.
 */
export function songLinkUrl(
  linkId: string,
  serviceUrl: string,
  slug: string | null = null,
): string {
  const service = trimmed(serviceUrl)
  if (slug) {
    const page = churchPageUrl(slug, 'song', linkId)
    return service === DEFAULT_BACKEND_URL
      ? page
      : `${page}?s=${encodeURIComponent(service)}`
  }
  return `${getPublicAppUrl()}/song/${linkId}?s=${encodeURIComponent(service)}`
}
