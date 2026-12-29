import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The app hears the server over one socket: the stream's messages (OBS,
 * YouTube, the start's progress) come on it too, where every component that
 * started or showed the stream used to open a socket of its own.
 */

const SETTLE_MS = 3000

/** Counts the sockets the page opens to the server's /ws. */
function countSockets(page: Page) {
  const opened: string[] = []
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).pathname === '/ws') opened.push(socket.url())
  })
  return opened
}

test.beforeEach(async ({ page }) => {
  await setAppLanguage(page, 'en')
})

for (const path of ['/songs', '/livestream']) {
  test(`${path} opens one socket to the server`, async ({ page }) => {
    const opened = countSockets(page)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    // A second socket would have opened by then.
    await page.waitForTimeout(SETTLE_MS)
    expect(opened).toHaveLength(1)
  })
}

test("the stream's start progress comes over the app's socket", async ({
  page,
}) => {
  await page.routeWebSocket(/\/ws(\?|$)/, async (socket) => {
    socket.connectToServer()
    // After the page's own first messages, as a stream's progress comes.
    await page.waitForTimeout(500)
    socket.send(
      JSON.stringify({
        type: 'stream_start_progress',
        payload: {
          step: 'error',
          progress: 0,
          error: 'Failed to start stream',
          updatedAt: Date.now(),
        },
      }),
    )
  })
  await page.goto('/livestream')

  const error = page.getByTestId('stream-start-error')
  await expect(error).toBeVisible()
  await error.getByRole('button', { name: 'Dismiss' }).click()
  await expect(error).toHaveCount(0)
})
