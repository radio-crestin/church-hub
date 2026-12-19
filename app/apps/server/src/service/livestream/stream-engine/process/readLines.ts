/** The longest line kept by default (1 Mi characters): a longer one is dropped (and reported), never buffered whole. */
const MAX_LINE_CHARS = 1 << 20

/**
 * Calls `onLine` for each line of `stream` (\r too: FFmpeg's own updates).
 * A line longer than `maxLine` characters is dropped and reported to
 * `onTooLong`.
 */
export async function readLines(
  stream: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
  onTooLong?: (length: number) => void,
  maxLine = MAX_LINE_CHARS,
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  /** Characters of an over-long line dropped so far: the rest of it is dropped too. */
  let skipped = 0
  const take = (line: string) => {
    if (skipped > 0) {
      onTooLong?.(skipped + line.length)
      skipped = 0
    } else if (line.length > maxLine) onTooLong?.(line.length)
    else if (line) onLine(line)
  }
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (rest + decoder.decode(value, { stream: true })).split(
      /\r\n|\r|\n/,
    )
    rest = lines.pop() ?? ''
    for (const line of lines) take(line)
    if (rest.length > maxLine) {
      skipped += rest.length
      rest = ''
    }
  }
  if (rest || skipped > 0) take(rest)
}
