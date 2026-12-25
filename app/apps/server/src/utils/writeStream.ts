import { open } from 'node:fs/promises'

/**
 * Writes a stream to a new file as it arrives, however large it is, and
 * says how many bytes it held.
 */
export async function writeStream(
  path: string,
  stream: ReadableStream<Uint8Array> | null,
): Promise<number> {
  const file = await open(path, 'w')
  let bytes = 0
  try {
    const reader = stream?.getReader()
    for (;;) {
      const chunk = await reader?.read()
      if (!chunk || chunk.done) break
      await file.appendFile(chunk.value)
      bytes += chunk.value.byteLength
    }
    return bytes
  } finally {
    await file.close()
  }
}
