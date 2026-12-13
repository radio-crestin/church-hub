/**
 * Takes out of a text sent to PostHog anything that could point at a person,
 * a church or a way in (docs/privacy-policy.md): sign-in links, tokens in
 * query strings and fragments, credentials, API keys, emails, web and IP
 * addresses, home and user folders. Pure (no Node), so the client and the
 * server share it; the desktop shell has the same rules in Rust
 * (app/tauri/src/posthog/scrub.rs).
 */

/** What only the running machine knows: its home folder, computer and user name. */
export interface KnownSecrets {
  paths?: string[]
  names?: string[]
}

const SEPARATOR = String.raw`(?:\\{1,2}|/)+`

const RULES: [RegExp, string][] = [
  // Sign-in links: /api/auth/user/<token>
  [/\/api\/auth\/user\/[^\s/?#"'<>]+/gi, '/api/auth/user/<redacted>'],
  // Values in query strings and fragments: ?token=, ?s=, #t=, #g=, #c=, #remote=, …
  [/([?#&][\w.-]+=)[^&#\s"'<>]*/g, '$1<redacted>'],
  [/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, '$1 <redacted>'],
  // name: value and name=value secrets, as headers, JSON and settings print them
  [
    /\b(authorization|cookie|set-cookie|x-api-key|api[_-]?key|access[_-]?token|refresh[_-]?token|token|secret|client[_-]?secret|password|passwd|pwd)(["']?\s*[:=]\s*["']?)[^\s"',;&]+/gi,
    '$1$2<redacted>',
  ],
  // API keys by their known shapes (OpenAI, Google, GitHub, Slack, AWS)
  [
    /\b(?:sk|pk|rk)-[\w-]{16,}|\bAIza[\w-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b/g,
    '<key>',
  ],
  [/\b(?:https?|wss?):\/\/[^\s/"'?#]+/g, '<address>'],
  // Emails (a letter TLD, so `church-hub@0.1.108` stays a version)
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g, '<email>'],
  [
    /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
    '<ip>',
  ],
  // IPv6, full or with one group before `::` (so `std::fmt` stays)
  [
    /\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?/gi,
    '<ip>',
  ],
  // Home and user folders: C:\Users\<name> (any separator), /Users/<name>, /home/<name>
  [
    new RegExp(`\\b[A-Za-z]:${SEPARATOR}Users${SEPARATOR}[^\\\\/\\s"']+`, 'gi'),
    '~',
  ],
  [/\/(?:Users|home)\/[^/\s"']+/g, '~'],
]

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** A folder, whatever its case and separators (`\`, `/`, or `\\` as JSON prints it). */
function pathPattern(path: string): RegExp | null {
  const parts = path
    .split(/[\\/]+/)
    .filter(Boolean)
    .map(escapeRegExp)
  if (parts.length === 0) return null
  const leading = /^[\\/]/.test(path) ? SEPARATOR : ''
  return new RegExp(leading + parts.join(SEPARATOR), 'gi')
}

/** A computer or user name, as a whole word; shorter ones would hit ordinary words. */
function namePattern(name: string): RegExp | null {
  return name.length >= 3
    ? new RegExp(`\\b${escapeRegExp(name)}\\b`, 'gi')
    : null
}

// Not a text where the OS gives none (the browser build's stand-in `node:os`).
const texts = (values: unknown[] = []) =>
  values.filter((value): value is string => typeof value === 'string')

function knownPatterns(known: KnownSecrets): [RegExp, string][] {
  const paths = texts(known.paths).map((path) => [pathPattern(path), '~'])
  const names = texts(known.names).map((name) => [namePattern(name), '<name>'])
  return [...paths, ...names].filter(
    (rule): rule is [RegExp, string] => rule[0] !== null,
  )
}

export function scrubSecrets(text: string, known: KnownSecrets = {}): string {
  return [...knownPatterns(known), ...RULES].reduce(
    (scrubbed, [pattern, replacement]) =>
      scrubbed.replace(pattern, replacement),
    text,
  )
}

/** The same over every string in a JSON-like value. */
export function scrubSecretsIn<T>(value: T, known: KnownSecrets = {}): T {
  if (typeof value === 'string') return scrubSecrets(value, known) as T
  if (Array.isArray(value)) {
    return value.map((item) => scrubSecretsIn(item, known)) as T
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        scrubSecretsIn(item, known),
      ]),
    ) as T
  }
  return value
}
