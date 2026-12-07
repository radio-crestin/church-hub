/** A stream that sends nothing (not even its 15 s comment) this long is dead. */
const STALL_MS = 40_000

/**
 * Reads server-sent events from a fetch body until it ends, calling
 * `onEvent` with each; a stalled stream is cancelled (a phone that lost
 * its network often never hears the connection close).
 */
export async function readEventStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: string, data: string) => void,
): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let stall: ReturnType<typeof setTimeout> | undefined
  const watch = () => {
    clearTimeout(stall)
    stall = setTimeout(() => void reader.cancel(), STALL_MS)
  }
  try {
    watch()
    for (
      let read = await reader.read();
      !read.done;
      read = await reader.read()
    ) {
      watch()
      buffer += decoder.decode(read.value, { stream: true })
      let end = buffer.indexOf('\n\n')
      while (end >= 0) {
        const block = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        end = buffer.indexOf('\n\n')
        let event = 'message'
        const data: string[] = []
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim()
          else if (line.startsWith('data:'))
            data.push(line.slice(5).replace(/^ /, ''))
        }
        if (data.length > 0) onEvent(event, data.join('\n'))
      }
    }
  } finally {
    clearTimeout(stall)
  }
}
