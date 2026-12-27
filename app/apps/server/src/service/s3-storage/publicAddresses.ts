import type { S3Storage } from './types'

const withoutEnd = (address: string, end: string) =>
  end && address.endsWith(`/${end}`)
    ? address.slice(0, -end.length - 1)
    : address

/**
 * Where else the bucket's files may open, the likeliest first, for a public
 * address that doesn't open them: the bucket at the S3 address (where they
 * are written), the bucket's name missing from the end of the address given
 * or one too many there, or its folder typed in as well. Never http in the
 * place of https.
 */
export function publicAddresses({
  endpoint,
  bucket,
  pathPrefix,
  publicBaseUrl,
}: S3Storage): string[] {
  const addresses = [
    `${endpoint}/${bucket}`,
    `${publicBaseUrl}/${bucket}`,
    withoutEnd(publicBaseUrl, pathPrefix),
    withoutEnd(publicBaseUrl, bucket),
  ]
  return [...new Set(addresses)].filter(
    (address) =>
      address !== publicBaseUrl &&
      (address.startsWith('https:') || publicBaseUrl.startsWith('http:')),
  )
}
