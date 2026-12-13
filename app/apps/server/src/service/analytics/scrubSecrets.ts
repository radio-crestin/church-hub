/**
 * Takes out of a text sent to PostHog anything that could point at a person,
 * a church or a way in (docs/privacy-policy.md): sign-in, listener, relay and
 * song links, tokens in query strings and fragments, credentials under any
 * name (`deviceToken`, `auth_token`, `newPassword`), API keys, emails, web
 * and IP addresses, home and user folders. Pure (no Node), so the client and
 * the server share it; the desktop shell has the same rules in Rust
 * (app/tauri/src/posthog/scrub.rs). No rule backtracks badly and a long
 * text is scrubbed over a window, then cut, so no input can make it slow.
 */

/** What only the running machine knows: its home folder, computer and user name. */
export interface KnownSecrets {
  paths?: string[]
  names?: string[]
}

/** Path separators as texts print them: `/`, `\`, `\\` (JSON), in any run. */
const SEPARATOR = String.raw`[\\/]+`

/** Longer texts are cut to this, after the scrub, with TRUNCATED at the end. */
export const MAX_TEXT = 8 * 1024
export const TRUNCATED = '…<truncated>'
/** Scrubbed past the cut, so a secret or an email across it is seen whole. */
const WINDOW = MAX_TEXT + 256

/** A name that holds a secret, in any case or style: `deviceToken`, `auth_token`, `x-api-key`. */
const SECRET_KEY =
  /token|secret|password|passwd|pwd|api[_-]?key|authorization|cookie|credential|passphrase|private[_-]?key/i
/** Short words that name a secret only as a whole part of a name (`dbPass`, `x-auth`, `sid`), not inside one (`keyboard`). */
const SECRET_WORDS = new Set(['pass', 'auth', 'sid', 'session', 'jwt', 'key'])

/** A name's parts: `userPass` → user, pass; `x-auth_key` → x, auth, key. */
const nameParts = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)

function isSecretName(name: string): boolean {
  return (
    SECRET_KEY.test(name) ||
    nameParts(name).some((part) => SECRET_WORDS.has(part))
  )
}

/** A join link's own parameters (`t`, `g`, `c`): secret when their value looks like a token. */
const LINK_PARAM = /^[tgc]$/
const TOKEN_VALUE = /^[A-Za-z0-9_-]{12,}$/
const LINK_TOKEN = /[A-Za-z0-9_-]{12,}/y

/** A value that is a secret by its name alone: `password`, `userPass`, a link's `t` holding a token. */
const holdsSecret = (name: string, value: string) =>
  isSecretName(name) || (LINK_PARAM.test(name) && TOKEN_VALUE.test(value))

type Rule = (text: string) => string

const replace =
  (pattern: RegExp, replacement: string): Rule =>
  (text) =>
    text.replace(pattern, replacement)

/** Names whose whole value is the secret, to the end of the line: every cookie pair, any Authorization scheme. */
const WHOLE_LINE = /cookie|authorization/i

const NAME = /[\w-]+/g
/** What joins a name to its value (`:`, `=`, quotes, escaped JSON's `\"`); group 1 opens a quoted value. */
const AFTER_NAME = /\\?["']?\s*[:=]\s*(\\?["']?)/y
/** A quoted value, to its closing quote (or the line's end); read ahead once, never backtracking. */
const QUOTED: Record<string, RegExp> = {
  '"': /(?:[^"\\\r\n]|\\.)*/y,
  "'": /(?:[^'\\\r\n]|\\.)*/y,
  '\\"': /[^\\\r\n]*/y,
  "\\'": /[^\\\r\n]*/y,
}
const TO_LINE_END = /[^\r\n]*/y
const WORD = /[^\s"',;&]+/y

/** Where the value starting at `at` ends: its closing quote, the line's end, or the word's. */
function valueEnd(text: string, at: number, quote: string, name: string) {
  const value = QUOTED[quote] ?? (WHOLE_LINE.test(name) ? TO_LINE_END : WORD)
  value.lastIndex = at
  return value.test(text) ? value.lastIndex : at
}

/** Where a token at `start` ends (`start` when none): only its own characters are read, so the scan stays linear. */
function linkTokenEnd(text: string, start: number): number {
  LINK_TOKEN.lastIndex = start
  return LINK_TOKEN.test(text) ? LINK_TOKEN.lastIndex : start
}

/**
 * name: value and name=value secrets, as headers, JSON (escaped too) and
 * settings print them, whatever the name's length: one pass over the
 * names, each tested whole (isSecretName); a quoted value goes to its
 * closing quote, a cookie or Authorization value to the line's end. A
 * link's `t`, `g`, `c` count when a token follows (`"t":"…"`).
 */
function redactSecretValues(text: string): string {
  let scrubbed = ''
  let copied = 0
  NAME.lastIndex = 0
  for (let name = NAME.exec(text); name; name = NAME.exec(text)) {
    const secret = isSecretName(name[0])
    if (!secret && !LINK_PARAM.test(name[0])) continue
    AFTER_NAME.lastIndex = NAME.lastIndex
    const joint = AFTER_NAME.exec(text)
    if (!joint) continue
    const start = AFTER_NAME.lastIndex
    const end = secret
      ? valueEnd(text, start, joint[1] ?? '', name[0])
      : linkTokenEnd(text, start)
    if (end === start) continue
    scrubbed += `${text.slice(copied, start)}<redacted>`
    copied = NAME.lastIndex = end
  }
  return scrubbed + text.slice(copied)
}

/** A run of 20 or more id or base64 characters: a token, a hash, a key, a secret path. */
const LONG_RUN = /[A-Za-z0-9+/=_-]{20,}/g
/** A run with a lowercase word between slashes is a path (`/churches/<id>/snapshots`): its parts are judged one by one. */
const PATH_WORD = /(?:^|\/)[a-z]{3,}(?:\/|$)/
/** A built file's name (`WebSocketContext-B9xk2Lq1.js`): code, not a secret. */
const CODE_FILE = /^\.(?:m?js|cjs|css|map|wasm|tsx?)\b/

/** Random-looking: letters with digits, or 22+ letters in both cases. */
const looksRandom = (run: string) =>
  run.length >= 20 &&
  ((/\d/.test(run) && /[A-Za-z]/.test(run)) ||
    (run.length >= 22 && /[a-z]/.test(run) && /[A-Z]/.test(run)))

const redactRun = (run: string) =>
  run.includes('/') && PATH_WORD.test(run)
    ? run
        .split('/')
        .map((part) => (looksRandom(part) ? '<redacted>' : part))
        .join('/')
    : looksRandom(run)
      ? '<redacted>'
      : run

/** Random-looking runs, in addresses and text alike (`/churches/<id>-<secret>/`, base64 keys). */
function redactRandomRuns(text: string): string {
  return text.replace(LONG_RUN, (run: string, at: number) =>
    CODE_FILE.test(text.slice(at + run.length, at + run.length + 6))
      ? run
      : redactRun(run),
  )
}

const PERCENT_ENCODED = /(?:%[0-9A-Fa-f]{2})+/g
/** Where the rules end a value: decoded, these would cut it short and let its rest through. */
const VALUE_END = /[\s&#"'<>,;]/g
const UTF8 = new TextEncoder()

/** A character as percent escapes again: `&` → `%26`. */
const escaped = (character: string) =>
  [...UTF8.encode(character)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('')

/** One run of escapes decoded, except what ends a value (`%26`, `%23`, `%20`, …), which stays escaped. */
function decodeRun(run: string): string {
  try {
    return decodeURIComponent(run).replace(VALUE_END, escaped)
  } catch {
    return run
  }
}

/**
 * Percent-encoded text decoded (twice encoded too), so the rules see
 * `password=…` and encoded links, with every value ending where it did:
 * `?token=abc%26def` stays one value.
 */
function decodePercents(text: string): string {
  let decoded = text
  for (let pass = 0; pass < 3; pass++) {
    const next = decoded.replace(PERCENT_ENCODED, decodeRun)
    if (next === decoded) break
    decoded = next
  }
  return decoded
}

// From each @ only, so the scan stays linear (a letter TLD, so `church-hub@0.1.108` stays a version)
const EMAIL_DOMAIN = /@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b/g
const EMAIL_LOCAL = /[^\s@"'<>(),;:]/

/** Emails, any letters before the @: back from each domain to where the address starts. */
function redactEmails(text: string): string {
  let scrubbed = ''
  let copied = 0
  for (const domain of text.matchAll(EMAIL_DOMAIN)) {
    let start = domain.index
    while (start > copied && EMAIL_LOCAL.test(text.charAt(start - 1))) start--
    if (start === domain.index) continue
    scrubbed += `${text.slice(copied, start)}<email>`
    copied = domain.index + domain[0].length
  }
  return scrubbed + text.slice(copied)
}

const RULES: Rule[] = [
  decodePercents,
  // Sign-in links: /api/auth/user/<token>
  replace(/\/api\/auth\/user\/[^\s/?#"'<>]+/gi, '/api/auth/user/<redacted>'),
  // Relay rooms, listener and song links: /signal/<secret>/check, /listen/<secret>, /song/<link>
  replace(/\/(signal|listen|song)\/[^\s/?#"'<>]+/gi, '/$1/<redacted>'),
  // A bare query string or fragment opening the text: `t=…&g=…`, `token=…&x=…`
  replace(/^([tgc]=|[\w.-]+=(?=[^&#\s"'<>]*&))[^&#\s"'<>]*/, '$1<redacted>'),
  // Values in query strings and fragments: ?token=, ?s=, #t=, #g=, #c=, #remote=, …
  replace(/([?#&][\w.-]+=)[^&#\s"'<>]*/g, '$1<redacted>'),
  // `\s+` before a class without spaces: no backtracking blow-up
  replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, '$1 <redacted>'),
  redactSecretValues,
  // API keys by their known shapes (OpenAI, Google, GitHub, Slack, AWS)
  replace(
    /\b(?:sk|pk|rk)-[\w-]{16,}|\bAIza[\w-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b/g,
    '<key>',
  ),
  replace(/\b(?:https?|wss?):\/\/[^\s/"'?#]+/g, '<address>'),
  redactEmails,
  replace(
    /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
    '<ip>',
  ),
  // IPv6, full or with one group before `::` (so `std::fmt` stays)
  replace(
    /\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?/gi,
    '<ip>',
  ),
  // Home and user folders: C:\Users\<name> (any separator), /Users/<name>, /home/<name>
  replace(
    new RegExp(`\\b[A-Za-z]:${SEPARATOR}Users${SEPARATOR}[^\\\\/\\s"']+`, 'gi'),
    '~',
  ),
  replace(/\/(?:Users|home)\/[^/\s"']+/g, '~'),
  redactRandomRuns,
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

function knownRules(known: KnownSecrets): Rule[] {
  const paths = texts(known.paths).map((path) => [pathPattern(path), '~'])
  const names = texts(known.names).map((name) => [namePattern(name), '<name>'])
  return [...paths, ...names]
    .filter((rule): rule is [RegExp, string] => rule[0] !== null)
    .map(([pattern, replacement]) => replace(pattern, replacement))
}

/** A character a secret, an email or an address can hold: a cut through such a run drops it. */
const TOKEN_CHAR = /[^\s"'<>()[\]{},;&]/

/** Cut to MAX_TEXT, without the last word-like run, which the cut (or the window) may have split. */
function cut(scrubbed: string): string {
  let end = Math.min(scrubbed.length, MAX_TEXT)
  while (end > 0 && TOKEN_CHAR.test(scrubbed.charAt(end - 1))) end--
  return scrubbed.slice(0, end) + TRUNCATED
}

/** The text scrubbed; a longer one scrubbed over WINDOW, then cut. */
export function scrubSecrets(text: string, known: KnownSecrets = {}): string {
  const scrubbed = [...knownRules(known), ...RULES].reduce(
    (scrubbing, rule) => rule(scrubbing),
    text.slice(0, WINDOW),
  )
  return text.length > MAX_TEXT ? cut(scrubbed) : scrubbed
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
        typeof item === 'string' && holdsSecret(key, item)
          ? '<redacted>'
          : scrubSecretsIn(item, known),
      ]),
    ) as T
  }
  return value
}
