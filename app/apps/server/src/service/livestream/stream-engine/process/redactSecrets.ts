/** `line` with each secret (a stream key) masked, before it is logged. */
export function redactSecrets(line: string, secrets: string[]): string {
  return secrets.reduce(
    (text, secret) => (secret ? text.split(secret).join('***') : text),
    line,
  )
}
