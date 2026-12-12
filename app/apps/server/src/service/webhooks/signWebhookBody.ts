import { createHmac } from 'node:crypto'

/** `sha256=<hex HMAC-SHA256 of body>`: the X-ChurchHub-Signature header. */
export function signWebhookBody(body: string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
}
