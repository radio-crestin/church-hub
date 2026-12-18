import { TerminalError } from '../TerminalError'

const tooBig = (max: number) =>
  new TerminalError(`A dropped file is at most ${max / 1024 / 1024} MB`, 413)

/**
 * A request's body, refused (413) as soon as it passes `max` bytes: by its
 * Content-Length before anything is read, and while reading when it has
 * none (chunked), so a large upload is never held in memory.
 */
export async function readCappedBody(
  req: Request,
  max: number,
): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > max) throw tooBig(max)
  if (!req.body) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = req.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel()
      throw tooBig(max)
    }
    chunks.push(value)
  }
  const body = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    body.set(chunk, at)
    at += chunk.byteLength
  }
  return body
}
