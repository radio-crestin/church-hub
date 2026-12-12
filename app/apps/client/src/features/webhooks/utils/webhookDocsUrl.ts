import { getApiUrl, isWebApp } from '~/config'

/**
 * The webhook payload in the API docs, on the server this page talks to;
 * null in the web app, whose server is reached only through its tunnel.
 */
export function webhookDocsUrl(): string | null {
  const api = isWebApp ? null : getApiUrl()
  return api ? `${api}/api/docs#webhook/live-event` : null
}
