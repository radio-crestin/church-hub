/**
 * The email check better-auth's code routes make (zod 4's `regexes.email`,
 * on the lowercased address), copied so a request is judged exactly as
 * better-auth will judge it.
 */
const EMAIL =
  /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/

/**
 * The address a code request names, keyed as better-auth keys its code
 * (lower case, never trimmed), or '' when better-auth wouldn't take it or
 * trimming would change it.
 */
export function bodyEmail(body: unknown): string {
  const email = (body as { email?: unknown } | undefined)?.email
  if (typeof email !== 'string' || email !== email.trim()) return ''
  const lower = email.toLowerCase()
  return EMAIL.test(lower) ? lower : ''
}
