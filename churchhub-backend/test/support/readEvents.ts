import { expect } from 'bun:test'

export type StreamEvent = { event: string; data: Record<string, unknown> }

/** An event stream's events as they come, in order, its heartbeats left out. */
export function readEvents(response: Response) {
  expect(response.status).toBe(200)
  expect(response.headers.get('X-Accel-Buffering')).toBe('no')
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  return {
    async next(): Promise<StreamEvent> {
      while (true) {
        const end = buffer.indexOf('\n\n')
        if (end >= 0) {
          const block = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (block.startsWith(':')) continue
          const field = (name: string) =>
            block.split('\n').find((line) => line.startsWith(`${name}:`))?.slice(name.length + 1).trim() ?? ''
          return { event: field('event'), data: JSON.parse(field('data')) }
        }
        const { value, done } = await reader.read()
        if (done) throw new Error('the stream ended')
        buffer += decoder.decode(value)
      }
    },
    cancel: () => reader.cancel(),
  }
}
