const TIMEOUT_MS = 10_000

async function publicText(url: string): Promise<string> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (answer.ok) return answer.text()
  await answer.body?.cancel()
  return ''
}

/**
 * What a visitor can ask for a listing with, having only `fileUrl`: each
 * folder of it may be the bucket, asked plainly or for the files under one
 * of the folders below. A policy may allow just one way: MinIO's public
 * folder lists its files when asked with `prefix=<folder>` alone, others
 * with the slash after it, or with a delimiter.
 */
function listingUrls(fileUrl: string): string[] {
  const { origin, pathname } = new URL(fileUrl)
  const folders = pathname.split('/').slice(1, -1).map(decodeURIComponent)
  return Array.from({ length: folders.length + 1 }, (_, depth) => {
    const inPath = folders.slice(0, depth).map(encodeURIComponent)
    const root = [origin, ...inPath, ''].join('/')
    const below = folders.slice(depth)
    const prefixes = below.flatMap((_, last) => {
      const prefix = below.slice(0, last + 1).join('/')
      return [prefix, `${prefix}/`]
    })
    return [
      root,
      ...['', ...prefixes].map(
        (prefix) =>
          `${root}?${new URLSearchParams({ prefix, delimiter: '/', 'max-keys': '1' })}`,
      ),
    ]
  }).flat()
}

/**
 * Whether the bucket of `fileUrl` tells anyone what it holds: that file's
 * address then leads to every other. Throws when the storage can't be
 * reached.
 */
export async function listsFilesAbove(fileUrl: string): Promise<boolean> {
  const answers = await Promise.all(listingUrls(fileUrl).map(publicText))
  return answers.some((text) => text.includes('<ListBucketResult'))
}
