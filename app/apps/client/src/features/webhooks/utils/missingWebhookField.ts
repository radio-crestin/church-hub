export type MissingWebhookField = 'name' | 'url' | 'events' | 'secret'

/** The first thing a save still needs, or null when it can save. */
export function missingWebhookField(form: {
  name: string
  url: string
  /** A URL is saved: an empty field keeps it. */
  hasUrl: boolean
  secret: string
  events: string[]
  /** A saved secret, but for another URL: it must be entered again. */
  needsSecretAgain: boolean
}): MissingWebhookField | null {
  if (!form.name.trim()) return 'name'
  if (!form.url.trim() && !form.hasUrl) return 'url'
  if (form.events.length === 0) return 'events'
  if (form.needsSecretAgain && !form.secret.trim()) return 'secret'
  return null
}
