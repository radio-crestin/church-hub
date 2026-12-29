import type { Page } from '@playwright/test'

/**
 * What page.route and page.on see of a page's requests, for one that reaches
 * the computer through an encrypted link (features/remote-access/tunnel):
 * the browser itself sees nothing of those.
 */

/**
 * From its next load on, answers the page's requests for `path` with `json`,
 * whatever the computer says.
 */
export async function answerInLink(
  page: Page,
  path: string,
  json: unknown,
  status = 200,
): Promise<void> {
  await page.addInitScript(
    ({ path, body, status }) => {
      if (typeof RTCPeerConnection === 'undefined') return
      const { prototype } = RTCPeerConnection
      const create = prototype.createDataChannel
      prototype.createDataChannel = function (...args) {
        const channel = create.apply(this, args)
        const send = channel.send.bind(channel) as (text: string) => void
        channel.send = (text: unknown) => {
          const asked = JSON.parse(String(text))
          if (asked.type !== 'http' || asked.path !== path) {
            return send(String(text))
          }
          const bytes = String.fromCharCode(...new TextEncoder().encode(body))
          const data = JSON.stringify({
            type: 'http',
            id: asked.id,
            status,
            headers: [['content-type', 'application/json']],
            body: btoa(bytes),
          })
          queueMicrotask(() =>
            channel.dispatchEvent(new MessageEvent('message', { data })),
          )
        }
        return channel
      }
    },
    { path, body: JSON.stringify(json), status },
  )
}

declare global {
  interface Window {
    /** Whether the computer greeted this page's last `/ws` on its link. */
    listensInLink?: boolean
  }
}

const watched = new WeakSet<Page>()

/** From its next load on, whether the page's socket in its link is greeted. */
export async function watchLinkSocket(page: Page): Promise<void> {
  if (watched.has(page)) return
  watched.add(page)
  await page.addInitScript(() => {
    if (typeof RTCPeerConnection === 'undefined') return
    const { prototype } = RTCPeerConnection
    const create = prototype.createDataChannel
    prototype.createDataChannel = function (...args) {
      const channel = create.apply(this, args)
      const send = channel.send.bind(channel) as (text: string) => void
      let last = 0
      channel.send = (text: unknown) => {
        const asked = JSON.parse(String(text))
        if (asked.type === 'ws-open' && /^\/ws(\?|$)/.test(asked.path)) {
          last = asked.id
          window.listensInLink = false
        }
        send(String(text))
      }
      channel.addEventListener('message', ({ data }) => {
        const said = JSON.parse(String(data))
        if (said.type === 'ws-message' && said.id === last) {
          window.listensInLink = true
        }
      })
      return channel
    }
  })
}
