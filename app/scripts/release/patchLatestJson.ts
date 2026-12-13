/**
 * CI's latest.json with the Mac entries pointing at the signed builds: the
 * same asset names (they are replaced in place), new signatures. Windows and
 * the release notes stay as CI wrote them.
 */
type UpdaterPlatform = { url: string; signature: string }
export type LatestJson = {
  version: string
  platforms: Record<string, UpdaterPlatform>
  [field: string]: unknown
}

export type SignedUpdate = {
  platform: string
  assetName: string
  signature: string
}

export function patchLatestJson(
  latest: LatestJson,
  updates: SignedUpdate[],
): LatestJson {
  const platforms = { ...latest.platforms }
  for (const { platform, assetName, signature } of updates) {
    const current = platforms[platform]
    if (!current) throw new Error(`latest.json has no ${platform} entry`)
    if (current.url.split('/').at(-1) !== assetName) {
      throw new Error(
        `latest.json's ${platform} points at ${current.url}, the signed build is ${assetName}`,
      )
    }
    platforms[platform] = { url: current.url, signature }
  }
  return { ...latest, platforms }
}
