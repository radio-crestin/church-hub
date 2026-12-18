/** CR LF, and every single character that ends a line (Python's splitlines). */
const LINE_BREAK = new RegExp(
  '\\r\\n|[\\n\\r\\v\\f\\x1c-\\x1e\\x85\\u2028\\u2029]',
)

/** A text's lines, on every kind of line break. */
export function splitLines(text: string): string[] {
  return text.split(LINE_BREAK)
}
