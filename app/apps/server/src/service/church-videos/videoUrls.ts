import { DEFAULT_BACKEND_URL } from '../backend/defaultBackendUrl'
import { getPublicAppUrl } from '../sync/cloud/getPublicAppUrl'

/** The service goes along (`?s=`), as in a song's link, unless it is the hub's own. */
function pageUrl(path: string, serviceUrl: string): string {
  const service = serviceUrl.replace(/\/+$/, '')
  const query =
    service === DEFAULT_BACKEND_URL ? '' : `?s=${encodeURIComponent(service)}`
  return `${getPublicAppUrl()}${path}${query}`
}

/** Where anyone watches the video, live and afterwards. */
export const watchUrlOf = (id: string, serviceUrl: string) =>
  pageUrl(`/live/${id}`, serviceUrl)

/** The player alone, for another website's iframe. */
export const embedUrlOf = (id: string, serviceUrl: string) =>
  pageUrl(`/embed/${id}`, serviceUrl)

/** The secret page: its token stays in the fragment, which no server is sent. */
export const videoPageUrlOf = (token: string, serviceUrl: string) =>
  `${pageUrl('/videos', serviceUrl)}#t=${token}`
