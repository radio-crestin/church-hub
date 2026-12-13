import { request } from '@playwright/test'

/**
 * Follows a sign-in's address the way a browser would, its cookies kept
 * between redirects (better-auth keeps the sign-in's state in one), to the
 * page it ends on: that page's text.
 */
export async function followSignIn(url: string): Promise<string> {
  const browser = await request.newContext()
  try {
    return await (await browser.get(url)).text()
  } finally {
    await browser.dispose()
  }
}
