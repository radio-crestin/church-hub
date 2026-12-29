import { plainFetch } from './plainFetch'

/**
 * Whether this page is a livestream screen (`/screen/<id>`), which the
 * computer's door lets read what it draws as it is: OBS shows it at the
 * address it has always had. Any other screen goes through the link.
 */
export async function isOpenStreamScreen(): Promise<boolean> {
  const id = /^\/screen\/(\d+)\/?$/.exec(window.location.pathname)?.[1]
  if (!id) return false
  const response = await plainFetch(`/api/screens/${id}`)
  return response.ok
}
