import type { EmailSettings } from './emailSettings'

/** One email, its text and its HTML. */
export interface Email {
  to: string
  subject: string
  text: string
  html: string
}

/**
 * Sends one email through Telnyx's Email API, from EMAIL_FROM, with an
 * Idempotency-Key so a retried request never sends it twice. Logs only
 * Telnyx's status, never the address or the body. False when Telnyx
 * refused or couldn't be reached.
 */
export async function sendEmail(settings: EmailSettings, email: Email): Promise<boolean> {
  const response = await fetch(settings.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${settings.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({
      from: { email: settings.from, name: 'Church Hub' },
      to: [email.to],
      subject: email.subject,
      text_body: email.text,
      html_body: email.html,
    }),
  }).catch((error: unknown) => {
    console.error('[email] Telnyx unreachable:', error instanceof Error ? error.message : error)
    return null
  })
  if (response && !response.ok) console.error(`[email] Telnyx refused (${response.status})`)
  return response?.ok ?? false
}
