import type { Tunnel } from '~/features/remote-access'
import { askThrough } from './askThrough'
import { plainFetch } from './plainFetch'

/**
 * The sign-in this browser kept as a cookie, from before the network was
 * encrypted, as one of its own that only ever travels inside the link: the
 * page can't read the cookie, so the browser brings it to the computer itself
 * (once more in the open, then it is gone). Null when it kept none.
 */
export async function moveCookieSignIn(tunnel: Tunnel): Promise<string | null> {
  const move = await askThrough<{ code: string }>(tunnel, '/api/auth/moves')
  if (!move) return null
  const brought = await plainFetch(`/api/direct-link/moves/${move.code}`, {
    method: 'POST',
    credentials: 'same-origin',
  })
  if (!brought.ok) return null
  const signIn = await askThrough<{ token: string }>(
    tunnel,
    `/api/auth/moves/${move.code}`,
  )
  return signIn?.token ?? null
}
