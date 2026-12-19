import { type APIRequestContext, expect } from '@playwright/test'

import { rawRequest } from './raw-request'

const PASSWORD = 'e2e-signed-in-123'

/**
 * A new account holding exactly `permissions`, signed in: its raw
 * `user_auth` token, to send as a cookie. `request` is the super admin.
 */
export async function signedInUser(
  request: APIRequestContext,
  baseURL: string,
  permissions: string[],
): Promise<string> {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E ${Date.now()}-${Math.random()}`,
      permissions,
      password: PASSWORD,
    },
  })
  expect([200, 201]).toContain(created.status())
  const userId = (await created.json()).data.user.id as number
  const login = await rawRequest(baseURL, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password: PASSWORD }),
  })
  expect(login.status).toBe(200)
  const cookie = [login.headers['set-cookie'] ?? []].flat().join('\n')
  const token = cookie.match(/user_auth=([^;]+)/)?.[1]
  expect(token, 'login sets a user_auth cookie').toBeTruthy()
  return token as string
}
