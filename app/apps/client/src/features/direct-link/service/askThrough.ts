import { type Tunnel, tunnelFetch } from '~/features/remote-access'

/** POSTs to the computer inside the link, before the page uses it; null: refused. */
export async function askThrough<T>(
  tunnel: Tunnel,
  path: string,
  body: unknown = {},
): Promise<T | null> {
  const request = new Request(new URL(path, window.location.origin), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const response = await tunnelFetch(tunnel, request, null)
  if (response.status === 401 || response.status === 404) return null
  if (!response.ok) throw new Error(`The computer said ${response.status}`)
  return ((await response.json()) as { data: T }).data
}
