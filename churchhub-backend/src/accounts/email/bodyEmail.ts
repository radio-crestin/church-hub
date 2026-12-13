/** The address a code request names, as better-auth keys its code (lower case), or '' for none. */
export function bodyEmail(body: unknown): string {
  const email = (body as { email?: unknown } | undefined)?.email
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}
