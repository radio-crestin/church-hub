/**
 * `serviceUrl` with a request's path and query: always the service's own
 * host, whatever the request asked for.
 */
export function urlOnHost(serviceUrl: string, requestUrl = '/'): URL {
  const url = new URL(serviceUrl)
  const requested = new URL(requestUrl, url)
  url.pathname = requested.pathname
  url.search = requested.search
  return url
}
