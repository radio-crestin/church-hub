const READ_TIMEOUT_MS = 60_000

/** A gzipped JSON object of the church's bucket, read and parsed. */
export async function readGzip<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(READ_TIMEOUT_MS),
  })
  if (!response.ok) throw new Error(`GET ${url} failed: ${response.status}`)
  if (!response.body) throw new Error(`GET ${url} returned no body`)
  const json = response.body.pipeThrough(new DecompressionStream('gzip'))
  return (await new Response(json).json()) as T
}
