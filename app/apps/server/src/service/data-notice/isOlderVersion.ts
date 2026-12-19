const SEMVER = /^\d+\.\d+\.\d+(?:[-+].*)?$/

/**
 * Whether `version` is older than `than`, by semver; false when either isn't
 * a version (a development build's "dev").
 */
export function isOlderVersion(version: string, than: string): boolean {
  if (!SEMVER.test(version) || !SEMVER.test(than)) return false
  return Bun.semver.order(version, than) < 0
}
