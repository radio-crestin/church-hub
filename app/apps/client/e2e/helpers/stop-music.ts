import { expect, type Page } from '@playwright/test'

/**
 * Stops the music the test server plays, so the next spec on that server
 * doesn't find a track playing (and the music bar at the bottom of its
 * pages). Sent as the app sends it, over the server's socket; it works with
 * the stand-in audio server gone too.
 */
export async function stopMusic(page: Page): Promise<void> {
  if (!page.url().startsWith('http')) await page.goto('/')
  const stopped = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const socket = new WebSocket(
          `${location.origin.replace(/^http/, 'ws')}/ws`,
        )
        const done = (result: boolean) => {
          socket.close()
          resolve(result)
        }
        const timer = setTimeout(() => done(false), 10_000)
        socket.onopen = () =>
          socket.send(JSON.stringify({ type: 'music_stop' }))
        socket.onmessage = (event) => {
          const message = JSON.parse(String(event.data))
          if (message.type === 'music_state' && !message.payload.currentTrack) {
            clearTimeout(timer)
            done(true)
          }
        }
        socket.onerror = () => done(false)
      }),
  )
  expect(stopped, 'the music stopped').toBe(true)
}
