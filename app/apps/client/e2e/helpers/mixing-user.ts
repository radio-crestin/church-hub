import { type APIRequestContext, expect } from '@playwright/test'

import { rawRequest } from './raw-request'

const PASSWORD = 'e2e-agents-123'

/** A new user with just these permissions (not an administrator). */
export async function createUser(
  request: APIRequestContext,
  permissions: string[],
): Promise<number> {
  const res = await request.post('/api/users', {
    data: {
      name: `E2E Agents ${Date.now()}-${Math.random()}`,
      permissions,
      password: PASSWORD,
    },
  })
  expect([200, 201]).toContain(res.status())
  return (await res.json()).data.user.id as number
}

/** Signs a user in and returns the raw `user_auth` token from the cookie. */
export async function loginToken(
  baseURL: string,
  userId: number,
): Promise<string> {
  const res = await rawRequest(baseURL, '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password: PASSWORD }),
  })
  expect(res.status).toBe(200)
  const cookie = [res.headers['set-cookie'] ?? []].flat().join('\n')
  const token = cookie.match(/user_auth=([^;]+)/)?.[1]
  expect(token, 'login sets a user_auth cookie').toBeTruthy()
  return token as string
}
