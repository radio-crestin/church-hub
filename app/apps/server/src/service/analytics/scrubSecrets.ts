/**
 * Takes out of a text sent to PostHog anything that could point at a person,
 * a church or a way in (docs/privacy-policy.md): sign-in, listener, relay and
 * song links, tokens in query strings and fragments, credentials under any
 * name (`deviceToken`, `auth_token`, `newPassword`), API keys, emails, web
 * and IP addresses, home and user folders. Pure (no Node), so the client and
 * the server share it; the desktop shell has the same rules in Rust
 * (app/tauri/src/posthog/scrub.rs). Every repetition is bounded and texts
 * are cut at MAX_TEXT, so no input can make it slow.
 */

/** What only the running machine knows: its home folder, computer and user name. */
export interface KnownSecrets {
  paths?: string[]
  names?: string[]
}

/** Path separators as texts print them: `/`, `\`, `\\` (JSON), in any run. */
const SEPARATOR = String.raw`[\\/]+`

/** Longer texts are cut here, with TRUNCATED at the end. */
export const MAX_TEXT = 8 * 1024
export const TRUNCATED = '…<truncated>'

/** A name that holds a secret, in any case or style: `deviceToken`, `auth_token`, `x-api-key`. */
const SECRET_NAME =
  'token|secret|password|passwd|pwd|api[_-]?key|authorization|cookie|credential|passphrase|private[_-]?key'
const SECRET_KEY = new RegExp(SECRET_NAME, 'i')

const RULES: [RegExp, string][] = [
  // Sign-in links: /api/auth/user/<token>
  [/\/api\/auth\/user\/[^\s/?#"'<>]+/gi, '/api/auth/user/<redacted>'],
  // Relay rooms, listener and song links: /signal/<secret>/check, /listen/<secret>, /song/<link>
  [/\/(signal|listen|song)\/[^\s/?#"'<>]+/gi, '/$1/<redacted>'],
  // Values in query strings and fragments: ?token=, ?s=, #t=, #g=, #c=, #remote=, …
  [/([?#&][\w.-]+=)[^&#\s"'<>]*/g, '$1<redacted>'],
  [/\b(Bearer|Basic)\s{1,4}[\w.~+/=-]+/gi, '$1 <redacted>'],
  // name: value and name=value secrets, as headers, JSON and settings print
  // them; the name's parts around the secret word are bounded
  [
    new RegExp(
      `\\b([\\w-]{0,40}?(?:${SECRET_NAME})[\\w-]{0,40})(["']?\\s{0,4}[:=]\\s{0,4}["']?)[^\\s"',;&]+`,
      'gi',
    ),
    '$1$2<redacted>',
  ],
  // API keys by their known shapes (OpenAI, Google, GitHub, Slack, AWS)
  [
    /\b(?:sk|pk|rk)-[\w-]{16,}|\bAIza[\w-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b/g,
    '<key>',
  ],
  [/\b(?:https?|wss?):\/\/[^\s/"'?#]+/g, '<address>'],
  // Emails, any letters before the @ (a letter TLD, so `church-hub@0.1.108` stays a version)
  [
    /[^\s@"'<>(),;:]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.[A-Za-z]{2,24}\b/g,
    '<email>',
  ],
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

const capped = (text: string) =>
  text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) + TRUNCATED : text

export function scrubSecrets(text: string, known: KnownSecrets = {}): string {
  return [...knownPatterns(known), ...RULES].reduce(
    (scrubbed, [pattern, replacement]) =>
      scrubbed.replace(pattern, replacement),
    capped(text),
  )
}

/** The same over every string in a JSON-like value; a text under a secret's name goes whole. */
export function scrubSecretsIn<T>(value: T, known: KnownSecrets = {}): T {
  if (typeof value === 'string') return scrubSecrets(value, known) as T
  if (Array.isArray(value)) {
    return value.map((item) => scrubSecretsIn(item, known)) as T
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        typeof item === 'string' && SECRET_KEY.test(key)
          ? '<redacted>'
          : scrubSecretsIn(item, known),
      ]),
    ) as T
  }
  return value
}

/**
 * A request's path as its route (`/api/songs/12` → `/api/songs/:id`): ids
 * and anything not a plain word go, and the secrets above.
 */
export function routeOf(path: string): string {
  return scrubSecrets(path)
    .split('/')
    .map((part) => (/^[a-z][a-z_-]*$|^<\w+>$|^$/i.test(part) ? part : ':id'))
    .join('/')
}
