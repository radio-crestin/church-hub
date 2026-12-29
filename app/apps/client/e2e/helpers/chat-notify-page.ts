import {
  type BrowserContext,
  expect,
  type Page,
  type WebSocket,
} from '@playwright/test'

import { watchLinkSocket } from './in-link'

/**
 * A page whose system notifications are recorded and which can be put out
 * of view: the Notification API (the browser's, or the desktop app's
 * notification plugin, which stands in for it) granted and recording what
 * it shows.
 */

export interface Notice {
  title: string
  body: string
  tag: string
  silent: boolean
}

declare global {
  interface Window {
    notices: Notice[]
    pageHidden: boolean
  }
}

export async function recordNotices(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    window.notices = []
    window.pageHidden = false
    class RecordedNotification {
      static permission = 'granted'
      static requestPermission = async () => 'granted'
      onclick: (() => void) | null = null
      constructor(title: string, options: Omit<Notice, 'title'>) {
        window.notices.push({ title, ...options })
      }
      close() {}
    }
    Object.assign(window, { Notification: RecordedNotification })
    Object.defineProperty(document, 'visibilityState', {
      get: () => (window.pageHidden ? 'hidden' : 'visible'),
    })
  })
}

export const notices = (page: Page) => page.evaluate(() => window.notices)

export async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((hidden) => {
    window.pageHidden = hidden
    document.dispatchEvent(new Event('visibilitychange'))
  }, hidden)
}

/** Puts the PC's window behind another app's: still visible, without the focus. */
export async function setBehind(page: Page, behind: boolean): Promise<void> {
  await page.evaluate((behind) => {
    document.hasFocus = () => !behind
    window.dispatchEvent(new Event(behind ? 'blur' : 'focus'))
  }, behind)
}

/**
 * Runs `load` (a navigation) and waits until the page's socket is greeted:
 * from then on every `chat_changed` ping reaches it. The app may open its
 * socket again once its pages load, so the last one counts.
 */
export async function listening(
  page: Page,
  load: () => Promise<unknown>,
): Promise<void> {
  const greetings: Promise<void>[] = []
  const onSocket = (socket: WebSocket) => {
    if (!socket.url().endsWith('/ws')) return
    greetings.push(
      new Promise((resolve) => socket.once('framereceived', () => resolve())),
    )
  }
  page.on('websocket', onSocket)
  await watchLinkSocket(page)
  await load()
  await page.waitForLoadState('networkidle')
  await expect
    .poll(
      async () =>
        greetings.length > 0 ||
        (await page.evaluate(() => window.listensInLink === true)),
    )
    .toBe(true)
  await greetings.at(-1)
  page.off('websocket', onSocket)
}
