import { open } from 'node:fs/promises'

/** A file's first `length` bytes (fewer when it is shorter). */
export async function readFileStart(
  path: string,
  length: number,
): Promise<Uint8Array> {
  const file = await open(path, 'r')
  try {
    const bytes = new Uint8Array(length)
    const { bytesRead } = await file.read(bytes, 0, length, 0)
    return bytes.subarray(0, bytesRead)
  } finally {
    await file.close()
  }
}
