import { WEB_APP_API_ORIGIN } from '~/config'

/**
 * Signs in on the church PC with a device token (POST
 * /api/auth/device-login), through `send` (the tunnel to the PC): the
 * session token of the device's user, sent as X-User-Auth from then on.
 */
export async function deviceLogin(
  send: (request: Request) => Promise<Response>,
  deviceToken: string,
): Promise<string> {
  const response = await send(
    new Request(`${WEB_APP_API_ORIGIN}/api/auth/device-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: deviceToken }),
    }),
  )
  if (!response.ok) throw new Error(`device login: HTTP ${response.status}`)
  const { token } = (await response.json()) as { token: string }
  return token
}
