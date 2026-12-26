export const PART_BYTES = 4 * 1024 * 1024
const AT_ONCE = 8

/**
 * Reads a file of `size` bytes in parts, several at once, and gives its
 * bytes in order. `readPart` reads one, given its Range header; the first
 * that fails, or `signal`, stops the others.
 */
export async function readMediaParts(
  size: number,
  readPart: (range: string, stop: AbortSignal) => Promise<BlobPart[]>,
  signal: AbortSignal,
): Promise<BlobPart[]> {
  const parts: BlobPart[][] = Array(Math.ceil(size / PART_BYTES))
  const failed = new AbortController()
  const stop = () => failed.abort()
  signal.addEventListener('abort', stop)
  let next = 0
  const readNext = async (): Promise<void> => {
    while (next < parts.length) {
      const index = next++
      const start = index * PART_BYTES
      const end = Math.min(start + PART_BYTES, size) - 1
      parts[index] = await readPart(`bytes=${start}-${end}`, failed.signal)
    }
  }
  try {
    signal.throwIfAborted()
    await Promise.all(Array.from({ length: AT_ONCE }, readNext))
    return parts.flat()
  } finally {
    stop()
    signal.removeEventListener('abort', stop)
  }
}
