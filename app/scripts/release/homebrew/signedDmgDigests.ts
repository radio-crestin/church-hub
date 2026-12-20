import { execFileSync } from 'node:child_process'

import { MACOS_TARGETS, macosAssetNames } from '../macosTargets'
import { RELEASE_REPO } from '../releaseBuildEnv'

type Asset = {
  name: string
  digest: string | null
  uploader: { login: string; type: string }
}

export type DmgDigests = Record<'arm64' | 'x64', string>

/**
 * The sha256 of each Mac's versioned DMG on a published release, as GitHub
 * computed it on upload. Both must be the signed, notarized DMGs the release
 * Mac uploaded (release:macos:publish, as a person); CI uploads its unsigned
 * ones as a bot, so a bot's DMG means the publish step is missing, or CI ran
 * again after it.
 */
export function signedDmgDigests(tag: string, version: string): DmgDigests {
  const { assets } = JSON.parse(
    execFileSync('gh', ['api', `repos/${RELEASE_REPO}/releases/tags/${tag}`], {
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout: 60_000,
    }).toString(),
  ) as { assets: Asset[] }
  const digests = {} as DmgDigests
  for (const target of MACOS_TARGETS) {
    const name = macosAssetNames(target, version).versionedDmg
    const asset = assets.find((candidate) => candidate.name === name)
    if (!asset) throw new Error(`${tag} has no ${name}`)
    if (asset.uploader.type === 'Bot') {
      throw new Error(
        `${tag}'s ${name} is CI's unsigned build (uploaded by ${asset.uploader.login}): run bun run release:macos:publish -- ${tag} first (docs/macos-signing.md).`,
      )
    }
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset.digest ?? '')?.[1]
    if (!sha256) throw new Error(`GitHub has no sha256 for ${tag}'s ${name}`)
    digests[target.arch] = sha256
  }
  return digests
}
