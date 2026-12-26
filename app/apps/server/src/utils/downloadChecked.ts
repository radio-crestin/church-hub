import { rename, rm } from 'node:fs/promises'

import { toErrorMessage } from './toErrorMessage'

/** Nothing arriving for this long is a connection that hangs. */
const STALLED_MS = 30_000

/** Why a download failed; `status` is the answer that refused it. */
export class DownloadError extends Error {
  constructor(
    message: string,
    readonly reason: 'unreachable' | 'refused' | 'damaged',
    readonly status?: number,
  ) {
    super(message)
    this.name = 'DownloadError'
  }
}

/**
 * Streams a download into `file` (through `<file>.part`), checked against
 * its known SHA-256 before it takes the name. Throws a {@link DownloadError};
 * `onBytes` hears how much has arrived.
 */
export async function downloadChecked(
  { url, sha256 }: { url: string; sha256: string },
  file: string,
  onBytes?: (received: number) => void,
): Promise<void> {
  const abort = new AbortController()
  let stalled: ReturnType<typeof setTimeout> | undefined
  const stillComing = () => {
    clearTimeout(stalled)
    stalled = setTimeout(
      () => abort.abort(new Error(`nothing for ${STALLED_MS} ms`)),
      STALLED_MS,
    )
  }
  const unreachable = (error: unknown): never => {
    throw new DownloadError(
      `Could not download ${url}: ${toErrorMessage(error)}`,
      'unreachable',
    )
  }

  const part = `${file}.part`
  try {
    stillComing()
    const response = await fetch(url, { signal: abort.signal }).catch(
      unreachable,
    )
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new DownloadError(
        `Could not download ${url}: ${response.status} ${response.statusText}`,
        'refused',
        response.status,
      )
    }
    const writer = Bun.file(part).writer()
    const hasher = new Bun.CryptoHasher('sha256')
    const reader = response.body.getReader()
    let received = 0
    try {
      for (;;) {
        const { done, value } = await reader.read().catch(unreachable)
        if (done) break
        stillComing()
        hasher.update(value)
        writer.write(value)
        received += value.length
        onBytes?.(received)
      }
    } finally {
      await writer.end()
    }
    const sum = hasher.digest('hex')
    if (sum !== sha256) {
      throw new DownloadError(
        `${url} has checksum ${sum}, expected ${sha256}`,
        'damaged',
      )
    }
    await rename(part, file)
  } catch (error) {
    await rm(part, { force: true })
    throw error
  } finally {
    clearTimeout(stalled)
  }
}
