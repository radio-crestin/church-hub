import { rename, rm } from 'node:fs/promises'

import type { PinnedDownload } from './voiceIsolatorPackages'

/** Streams a download into `file` (through `<file>.part`), checked against its pinned SHA-256 before it takes the name. */
export async function downloadPinned(
  { url, sha256 }: PinnedDownload,
  file: string,
): Promise<void> {
  const response = await fetch(url)
  if (!response.ok || !response.body) {
    throw new Error(
      `Could not download ${url}: ${response.status} ${response.statusText}`,
    )
  }
  const part = `${file}.part`
  const writer = Bun.file(part).writer()
  const hasher = new Bun.CryptoHasher('sha256')
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      hasher.update(value)
      writer.write(value)
    }
  } finally {
    await writer.end()
  }
  const sum = hasher.digest('hex')
  if (sum !== sha256) {
    await rm(part, { force: true })
    throw new Error(`${url} has checksum ${sum}, expected ${sha256}`)
  }
  await rename(part, file)
}
