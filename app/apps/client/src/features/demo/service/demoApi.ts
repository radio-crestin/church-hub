import { WEB_APP_API_ORIGIN } from '~/config'

/** A call to the demo's own server (its tunnel must be installed). */
export async function demoApi<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${WEB_APP_API_ORIGIN}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`Demo: ${path} → ${response.status}`)
  return ((await response.json()) as { data: T }).data
}
