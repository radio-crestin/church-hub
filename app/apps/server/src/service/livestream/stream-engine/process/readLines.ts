/** Calls `onLine` for each line of `stream` (\r too: FFmpeg's own updates). */
export async function readLines(
  stream: ReadableStream<Uint8Array>,
  onLine: (line: string) => void,
): Promise<void> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (rest + decoder.decode(value, { stream: true })).split(
      /\r\n|\r|\n/,
    )
    rest = lines.pop() ?? ''
    for (const line of lines) if (line) onLine(line)
  }
  if (rest) onLine(rest)
}
