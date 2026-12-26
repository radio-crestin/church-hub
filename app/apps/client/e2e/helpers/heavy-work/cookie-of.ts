import type { APIRequestContext } from '@playwright/test'

/** The signed-in session's Cookie header, for a request Playwright doesn't make. */
export async function cookieOf(api: APIRequestContext): Promise<string> {
  const { cookies } = await api.storageState()
  return cookies.map(({ name, value }) => `${name}=${value}`).join('; ')
}
