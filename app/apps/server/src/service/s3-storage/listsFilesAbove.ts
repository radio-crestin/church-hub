const TIMEOUT_MS = 10_000

async function publicText(url: string): Promise<string> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (answer.ok) return answer.text()
  await answer.body?.cancel()
  return ''
}

/**
 * Whether a folder above `fileUrl` tells anyone what the bucket holds: that
 * file's address then leads to every other. Throws when the storage can't
 * be reached.
 */
export async function listsFilesAbove(fileUrl: string): Promise<boolean> {
  const { origin, pathname } = new URL(fileUrl)
  const folders = pathname.split('/').slice(1, -1)
  const above = Array.from({ length: folders.length + 1 }, (_, depth) =>
    [origin, ...folders.slice(0, depth), ''].join('/'),
  )
  const answers = await Promise.all(above.map(publicText))
  return answers.some((text) => text.includes('<ListBucketResult'))
}
