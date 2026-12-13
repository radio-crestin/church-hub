import { createHmac } from 'node:crypto'
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** One POST a webhook received: its path, headers and raw body. */
export interface ReceivedWebhook {
  path: string
  headers: IncomingHttpHeaders
  body: string
}

/**
 * A local stand-in for a church's own system receiving webhooks: it records
 * every request and answers each with the next planned status (200 once
 * the plan runs out).
 */
export interface WebhookReceiver {
  url: string
  received: ReceivedWebhook[]
  /**
   * The statuses to answer the next requests with, in order, in place of
   * any left from an earlier plan.
   */
  planAnswers: (...statuses: number[]) => void
  close: () => Promise<void>
}

export async function startWebhookReceiver(): Promise<WebhookReceiver> {
  const received: ReceivedWebhook[] = []
  const planned: number[] = []
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (chunk: Buffer) => chunks.push(chunk))
    req.on('end', () => {
      received.push({
        path: req.url ?? '',
        headers: req.headers,
        body: Buffer.concat(chunks).toString('utf8'),
      })
      res.writeHead(planned.shift() ?? 200)
      res.end()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}/hook`,
    received,
    planAnswers: (...statuses) => {
      planned.splice(0, planned.length, ...statuses)
    },
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

/** The X-ChurchHub-Signature a receiver computes for `body` with `secret`. */
export const expectedSignature = (body: string, secret: string) =>
  `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
