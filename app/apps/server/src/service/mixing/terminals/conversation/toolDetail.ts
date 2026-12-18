/** A tool's detail line is at most this long. */
const DETAIL_MAX = 300

const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text

/** The input field that says the most about a call, in the order tried. */
const TELLING = [
  'command',
  'cmd',
  'file_path',
  'path',
  'pattern',
  'url',
  'query',
  'description',
  'plan',
  'prompt',
]

/**
 * A tool call's input in one line, as the conversation shows it under the
 * tool's name: its command, file, pattern or URL when it has one, else its
 * arguments as compact JSON.
 */
export function toolDetail(input: unknown): string {
  if (input === null || input === undefined) return ''
  if (typeof input !== 'object') return cut(String(input), DETAIL_MAX)
  const record = input as Record<string, unknown>
  for (const key of TELLING) {
    const value = record[key]
    if (typeof value === 'string' && value.trim()) {
      return cut(value.trim().replace(/\s+/g, ' '), DETAIL_MAX)
    }
    if (
      Array.isArray(value) &&
      value.every((part) => typeof part === 'string')
    ) {
      return cut(value.join(' '), DETAIL_MAX)
    }
  }
  const json = JSON.stringify(record)
  return json === '{}' ? '' : cut(json, DETAIL_MAX)
}

/** A tool's result as text, cut to `max` characters. */
export function toolOutput(content: unknown, max: number): string {
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content
            .map((part) =>
              part && typeof part === 'object' && 'text' in part
                ? String((part as { text: unknown }).text)
                : '',
            )
            .filter(Boolean)
            .join('\n')
        : content === null || content === undefined
          ? ''
          : JSON.stringify(content)
  return cut(text, max)
}
