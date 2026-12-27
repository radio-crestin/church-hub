import type { Page } from '@playwright/test'

/**
 * Keeps the page's sockets from opening until `release`: what the server
 * tells meanwhile reaches the page only if it reads it again.
 */
export async function holdSockets(page: Page) {
  const { promise: released, resolve: release } = Promise.withResolvers<void>()
  // Awaited: a route that returns without a server opens the page's socket.
  await page.routeWebSocket(/\/ws$/, async (ws) => {
    await released
    ws.connectToServer()
  })
  return { release }
}
