import { takeTurns } from '../../utils/takeTurns'

/**
 * sha256 (hex) of a whole file, read in short turns: a long video's seconds
 * never hold up a slide.
 */
export async function hashFile(path: string): Promise<string> {
  const turns = takeTurns()
  const hasher = new Bun.CryptoHasher('sha256')
  const reader = Bun.file(path).stream().getReader()
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    hasher.update(read.value)
    await turns.give()
  }
  return hasher.digest('hex')
}
