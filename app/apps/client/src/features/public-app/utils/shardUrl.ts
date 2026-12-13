/** A shard's address, beside its manifest; throws for one outside the manifest's folder. */
export function shardUrl(path: string, manifestUrl: string): URL {
  const url = new URL(path, manifestUrl)
  if (!url.href.startsWith(new URL('.', manifestUrl).href)) {
    throw new Error(`Shard ${path} is outside its library`)
  }
  return url
}
