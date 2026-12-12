/**
 * The URL as anyone may see it: scheme and host only (`https://hooks.slack.com/…`).
 * A webhook URL often carries its token in the path, the query or the
 * user:password part; that stays on the server.
 */
export function maskWebhookUrl(url: string): string | null {
  if (!url) return null
  const { protocol, host } = new URL(url)
  return `${protocol}//${host}/…`
}
