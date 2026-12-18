import { SyncError } from './SyncError'

/**
 * The token of an `Authorization: Bearer <token>` header. Without one the
 * call is refused (401) before anything is read for it from the bucket.
 */
export function readBearerToken(authorization: string | undefined): string {
  const token = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1]
  if (!token) throw new SyncError(401, 'unauthorized', 'Missing token')
  return token
}
