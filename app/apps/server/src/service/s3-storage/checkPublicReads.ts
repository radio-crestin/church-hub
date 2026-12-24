import type { S3Storage } from './types'

/**
 * How a page of another site reads the bucket's public address:
 * - `ready`: it can, and only what it has the address of
 * - `not_public`: the address answers no file to anyone
 * - `no_cors`: a browser refuses the answer to that site's pages
 * - `lists_files`: anyone can list the bucket, so one video leads to all
 */
export type PublicReads = 'ready' | 'not_public' | 'no_cors' | 'lists_files'

const TIMEOUT_MS = 10_000

/** Reads `fileUrl`, a file just written, as a page of `origin` would. */
export async function checkPublicReads(
  storage: S3Storage,
  fileUrl: string,
  origin: string,
): Promise<PublicReads> {
  const read = (url: string) =>
    fetch(url, {
      headers: { Origin: origin },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  const file = await read(fileUrl).catch(() => null)
  await file?.body?.cancel()
  if (!file?.ok) return 'not_public'
  const allowed = file.headers.get('Access-Control-Allow-Origin')
  if (allowed !== '*' && allowed !== origin) return 'no_cors'
  const root = await read(`${storage.publicBaseUrl}/`).catch(() => null)
  const listing = root?.ok ? await root.text() : ''
  return listing.includes('<ListBucketResult') ? 'lists_files' : 'ready'
}
