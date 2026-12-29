import type { Page } from '@playwright/test'

/**
 * What page.route and page.on see of a page's requests, for one that reaches
 * the computer through an encrypted link (features/remote-access/tunnel):
 * the browser itself sees nothing of those.
 */

declare global {
  interface Window {
    /** The test's own answers to what the page asks through its link, by path. */
    answersInLink?: Record<string, { status: number; body: string }>
    /** Whether the computer greeted this page's last `/ws` on its link. */
    listensInLink?: boolean
  }
}

const watched = new WeakSet<Page>()

/** From the page's next load on, its link is seen and answered by the test. */
export async function watchLink(page: Page): Promise<void> {
  if (watched.has(page)) return
  watched.add(page)
  await page.addInitScript(() => {
    if (typeof RTCPeerConnection === 'undefined') return
    const { prototype } = RTCPeerConnection
    const create = prototype.createDataChannel
    prototype.createDataChannel = function (...args) {
      const channel = create.apply(this, args)
      const send = channel.send.bind(channel) as (text: string) => void
      let lastSocket = 0
      channel.send = (text: unknown) => {
        const asked = JSON.parse(String(text))
        if (asked.type === 'ws-open' && /^\/ws(\?|$)/.test(asked.path)) {
          lastSocket = asked.id
          window.listensInLink = false
        }
        const answer =
          asked.type === 'http' && window.answersInLink?.[asked.path]
        if (!answer) return send(String(text))
        const bytes = new TextEncoder().encode(answer.body)
        const data = JSON.stringify({
          type: 'http',
          id: asked.id,
          status: answer.status,
          headers: [['content-type', 'application/json']],
          body: btoa(String.fromCharCode(...bytes)),
        })
        queueMicrotask(() =>
          channel.dispatchEvent(new MessageEvent('message', { data })),
        )
      }
      channel.addEventListener('message', ({ data }) => {
        const said = JSON.parse(String(data))
        if (said.type === 'ws-message' && said.id === lastSocket) {
          window.listensInLink = true
        }
      })
      return channel
    }
  })
}

/**
 * Answers the page's requests for `path` with `json`, whatever the computer
 * says: on the page open now, once it was loaded with watchLink, and on each
 * one after.
 */
export async function answerInLink(
  page: Page,
  path: string,
  json: unknown,
  status = 200,
): Promise<void> {
  const answer = ({ path, status, body }: Record<string, unknown>) => {
    window.answersInLink = {
      ...window.answersInLink,
      [String(path)]: { status: Number(status), body: String(body) },
    }
  }
  const given = { path, status, body: JSON.stringify(json) }
  await watchLink(page)
  await page.addInitScript(answer, given)
  await page.evaluate(answer, given)
}

/** The computer answers `path` again, on the page open now. */
export async function answerNoMoreInLink(
  page: Page,
  path: string,
): Promise<void> {
  await page.evaluate((path) => delete window.answersInLink?.[path], path)
}
