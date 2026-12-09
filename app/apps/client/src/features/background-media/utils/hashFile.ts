import { sha256 } from '@noble/hashes/sha2'

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/**
 * A file's sha256 (hex), read in chunks so a large video neither fills the
 * memory nor freezes the page: its name in the church's storage.
 */
export async function hashFile(file: Blob): Promise<string> {
  const hash = sha256.create()
  const reader = file.stream().getReader()
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    hash.update(read.value)
    // Let the page paint between chunks.
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return toHex(hash.digest())
}
