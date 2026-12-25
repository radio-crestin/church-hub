import { open } from 'node:fs/promises'

const PART_BYTES = 4 * 1024 * 1024

/** Copies a file a part at a time, so whoever waits for a large one hears how far it is. */
export async function copyFileInParts(
  from: string,
  to: string,
  onCopied?: (done: number, total: number) => void,
): Promise<void> {
  await using source = await open(from, 'r')
  await using target = await open(to, 'w')
  const { size } = await source.stat()
  const part = Buffer.allocUnsafe(PART_BYTES)
  let done = 0
  while (true) {
    const { bytesRead } = await source.read(part, 0, PART_BYTES, done)
    if (bytesRead === 0) break
    let written = 0
    while (written < bytesRead) {
      const { bytesWritten } = await target.write(
        part,
        written,
        bytesRead - written,
        done + written,
      )
      written += bytesWritten
    }
    done += bytesRead
    onCopied?.(done, size)
  }
  // On the disk before the file is put in another's place.
  await target.sync()
}
