import { rename, rm } from 'node:fs/promises'

import type { PinnedDownload } from './voiceIsolatorPackages'
import { text } from '../../planText/planText'
import { SaidError } from '../../planText/SaidError'

async function fetchPinned(url: string): Promise<Response> {
  try {
    return await fetch(url)
  } catch (error) {
    throw new SaidError(
      `Could not download ${url}: ${error instanceof Error ? error.message : String(error)}`,
      text('install.unreachable'),
    )
  }
}

/** Streams a download into `file` (through `<file>.part`), checked against its pinned SHA-256 before it takes the name. */
export async function downloadPinned(
  { url, sha256 }: PinnedDownload,
  file: string,
): Promise<void> {
  const response = await fetchPinned(url)
  if (!response.ok || !response.body) {
    throw new SaidError(
      `Could not download ${url}: ${response.status} ${response.statusText}`,
      text('install.refused', { status: response.status }),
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
    throw new SaidError(
      `${url} has checksum ${sum}, expected ${sha256}`,
      text('install.damaged'),
    )
  }
  await rename(part, file)
}
