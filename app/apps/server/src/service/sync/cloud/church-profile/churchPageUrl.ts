import { getPublicAppUrl } from '../getPublicAppUrl'

/**
 * A church's page on the web app, or a page under it (`song/<id>`): the one
 * place church URLs are built, on the configured web app's host.
 */
export function churchPageUrl(slug: string, ...path: string[]): string {
  const rest = path.map(encodeURIComponent).join('/')
  return `${getPublicAppUrl()}/${slug}${rest ? `/${rest}` : ''}`
}
