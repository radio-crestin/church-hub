import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

const API_KEY = 'e2e-telnyx-key'
export const EMAIL_FROM = 'no-reply@church-hub.e2e.test'
export const ALERT_TO = 'alerts@church-hub.e2e.test'

/** An email as the backend handed it to Telnyx. */
export interface SentEmail {
  authorization: string
  idempotencyKey: string
  from: { email: string; name?: string }
  to: string[]
  subject: string
  text: string
  html: string
}

/**
 * Telnyx's Email API for specs (POST /v2/email_messages): records every
 * email the backend sends, and answers as Telnyx does. The sync service is
 * pointed here (serviceEnv); `refuse` makes the next sends fail.
 */
export class FakeTelnyx {
  readonly sent: SentEmail[] = []
  refuse = false
  private server: Server | undefined

  async start(): Promise<void> {
    this.server = createServer((req, res) => {
      if (req.url !== '/v2/email_messages' || req.method !== 'POST') {
        res.writeHead(404).end()
        return
      }
      let body = ''
      req.on('data', (chunk) => {
        body += chunk
      })
      req.on('end', () => {
        if (this.refuse) {
          res.writeHead(422, { 'Content-Type': 'application/json' })
          res.end(
            JSON.stringify({ errors: [{ code: 'e2e', title: 'Refused' }] }),
          )
          return
        }
        const message = JSON.parse(body)
        this.sent.push({
          authorization: req.headers.authorization ?? '',
          idempotencyKey: String(req.headers['idempotency-key'] ?? ''),
          from: message.from,
          to: message.to,
          subject: message.subject,
          text: message.text_body,
          html: message.html_body,
        })
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ data: { id: `e2e-${this.sent.length}` } }))
      })
    })
    await new Promise<void>((resolve) =>
      this.server?.listen(0, '127.0.0.1', resolve),
    )
  }

  get url(): string {
    const { port } = this.server?.address() as AddressInfo
    return `http://127.0.0.1:${port}`
  }

  /** The sync service's settings that send its email here. */
  get serviceEnv(): Record<string, string> {
    return {
      TELNYX_API_KEY: API_KEY,
      TELNYX_API_URL: `${this.url}/v2/email_messages`,
      EMAIL_FROM,
      ADMIN_ALERT_EMAIL: ALERT_TO,
    }
  }

  /** The emails sent to `address`. */
  to(address: string): SentEmail[] {
    return this.sent.filter((email) => email.to.includes(address))
  }

  /** The code in the last email sent to `address`. */
  codeFor(address: string): string {
    const last = this.to(address).at(-1)
    const code = last?.subject.match(/\b\d{6}\b/)?.[0]
    if (!code) throw new Error(`no code was sent to ${address}`)
    return code
  }

  async stop(): Promise<void> {
    await new Promise((resolve) => this.server?.close(resolve))
  }
}
