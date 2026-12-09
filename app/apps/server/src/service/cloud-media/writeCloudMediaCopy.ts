import { claimCloudMediaCopy } from './cloudMediaCopy'
import type { CloudMediaEntry } from './types'

/**
 * Writes a gallery file's bytes from the church's bucket into this PC's
 * gallery (claimCloudMediaCopy): checked against its sha256 and length,
 * then put in place; a copy that doesn't match is thrown away. False when
 * another copy of the same file is being written. The stream is always
 * read to its end or cancelled, never left holding data.
 */
export async function writeCloudMediaCopy(
  id: string,
  entry: CloudMediaEntry,
  stream: ReadableStream<Uint8Array>,
  append: boolean,
): Promise<boolean> {
  const copy = claimCloudMediaCopy(id, append)
  if (!copy) {
    await stream.cancel()
    return false
  }
  const reader = stream.getReader()
  try {
    for (
      let read = await reader.read();
      !read.done;
      read = await reader.read()
    ) {
      await copy.write(read.value)
    }
    await copy.finish(entry)
    return true
  } catch (error) {
    await reader.cancel().catch(() => {})
    await copy.abort()
    throw error
  }
}
