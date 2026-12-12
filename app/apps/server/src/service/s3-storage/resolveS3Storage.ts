import type { S3Storage, S3StorageInput } from './types'
import { requireSameDestination } from '../secret-store'
import type { SecretPlace } from '../secret-store/secretPlace'

const trimSlashes = (value: string) => value.trim().replace(/^\/+|\/+$/g, '')

/**
 * Throws when a URL is not http(s), or carries a user name or password (the
 * public URL goes into every shared link and livestream event); the message
 * names the field.
 */
function requireHttpUrl(value: string, field: string): string {
  const url = new URL(value.trim())
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${field} must be an http(s) URL`)
  }
  if (url.username || url.password) {
    throw new Error(`${field} must not hold a user name or password`)
  }
  return url.toString().replace(/\/+$/, '')
}

/**
 * The storage a form describes, checked and trimmed. A missing secret is
 * the stored one, so the form never has to show it again, but only for the
 * same endpoint: a new one needs the secret entered again
 * (SecretDestinationChangedError), so it is never sent elsewhere.
 */
export function resolveS3Storage(
  input: S3StorageInput,
  stored: S3Storage | null,
  place: SecretPlace,
): S3Storage {
  const endpoint = requireHttpUrl(input.endpoint ?? '', 'Endpoint')
  const sentSecret = input.secretAccessKey?.trim()
  if (!sentSecret && stored?.secretAccessKey) {
    requireSameDestination({ ...stored }, { endpoint }, place.destination ?? [])
  }
  const secretAccessKey = sentSecret || stored?.secretAccessKey
  if (!secretAccessKey) throw new Error('The secret access key is required')
  if (!input.bucket?.trim() || !input.accessKeyId?.trim()) {
    throw new Error('The bucket and the access key are required')
  }

  return {
    endpoint,
    region: input.region?.trim() || null,
    bucket: input.bucket.trim(),
    pathPrefix: trimSlashes(input.pathPrefix ?? ''),
    accessKeyId: input.accessKeyId.trim(),
    secretAccessKey,
    publicBaseUrl: requireHttpUrl(input.publicBaseUrl ?? '', 'Public URL'),
  }
}
