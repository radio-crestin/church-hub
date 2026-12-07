/**
 * The bucket's public prefixes (README, "Cloud sync"): each church's
 * published library under its secret path, and the shared libraries.
 * Everything else in the bucket (church states, owners, backups) is private
 * and never served here, whatever the bucket's own policy says.
 */
const PUBLIC_KEY = /^(churches|libraries)\/[A-Za-z0-9_-][A-Za-z0-9._-]*(\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/

/** Whether `key` names an object under a public prefix (no `..`, no empty segment). */
export function isPublicKey(key: string): boolean {
  return PUBLIC_KEY.test(key) && !key.split('/').includes('..')
}
