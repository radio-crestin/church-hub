import type { S3StorageInput } from '../types'

const hostOf = (address: string): string | null => {
  try {
    return new URL(address.trim()).host || null
  } catch {
    return null
  }
}

/** Cloudflare R2: its S3 address never opens files to the public. */
const isR2 = (endpoint: string) =>
  hostOf(endpoint)?.endsWith('.r2.cloudflarestorage.com') ?? false

/**
 * The public address a bucket most likely has: its name under the S3
 * address, where its files are written (Hetzner, AWS S3, MinIO). Null while
 * either is missing, and for Cloudflare R2, which gives each bucket an
 * address of its own.
 */
export function publicAddressOf({
  endpoint,
  bucket,
}: Pick<S3StorageInput, 'endpoint' | 'bucket'>): string | null {
  const name = bucket.trim()
  if (!name || !hostOf(endpoint) || isR2(endpoint)) return null
  return `${endpoint.trim().replace(/\/+$/, '')}/${name}`
}

/**
 * The form after a change of its S3 address or bucket: the public address
 * follows them until the user gives one of their own.
 */
export function withPublicAddress(
  before: S3StorageInput,
  after: S3StorageInput,
): S3StorageInput {
  const isOwn =
    before.publicBaseUrl !== '' &&
    before.publicBaseUrl !== publicAddressOf(before)
  if (isOwn || after.publicBaseUrl !== before.publicBaseUrl) return after
  return { ...after, publicBaseUrl: publicAddressOf(after) ?? '' }
}

/**
 * What to say about a form's public address before anything is tried:
 * - `r2`: where Cloudflare R2 shows it, while it is missing
 * - `r2_private`: the same, as the S3 address stands in its place
 * - `no_bucket`: it is the S3 address without the bucket's name
 */
export function publicAddressHint(
  form: S3StorageInput,
): 'r2' | 'r2_private' | 'no_bucket' | null {
  const isAtEndpoint =
    hostOf(form.publicBaseUrl) !== null &&
    hostOf(form.publicBaseUrl) === hostOf(form.endpoint)
  if (isR2(form.endpoint)) {
    if (!form.publicBaseUrl.trim()) return 'r2'
    return isAtEndpoint ? 'r2_private' : null
  }
  const address = publicAddressOf(form)
  if (!address || !isAtEndpoint) return null
  const path = (url: string) => `${new URL(url.trim()).pathname}/`
  return path(form.publicBaseUrl).startsWith(path(address)) ? null : 'no_bucket'
}
