import { WEB_APP_API_ORIGIN } from '~/config'

/** A device signed in on the church PC. */
export interface DeviceSession {
  /** The session token of the device's user, sent as X-User-Auth. */
  token: string
  /** The PC's church on the cloud sync service; absent from an older PC. */
  church?: { id: string; serviceUrl: string }
}

/**
 * Signs in on the church PC with a device token (POST
 * /api/auth/device-login), through `send` (the tunnel to the PC): the
 * session of the device's user.
 */
export async function deviceLogin(
  send: (request: Request) => Promise<Response>,
  deviceToken: string,
): Promise<DeviceSession> {
  const response = await send(
    new Request(`${WEB_APP_API_ORIGIN}/api/auth/device-login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: deviceToken }),
    }),
  )
  if (!response.ok) throw new Error(`device login: HTTP ${response.status}`)
  return (await response.json()) as DeviceSession
}
