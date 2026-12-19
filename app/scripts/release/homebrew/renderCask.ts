import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { DmgDigests } from './signedDmgDigests'

const TEMPLATE = join(import.meta.dir, 'church-hub.rb')

/** One line of the cask, with its value swapped; it must be there exactly once. */
function replaceOnce(cask: string, pattern: RegExp, value: string): string {
  const matches = cask.match(new RegExp(pattern, 'gm'))?.length ?? 0
  if (matches !== 1)
    throw new Error(`church-hub.rb: expected one ${pattern}, found ${matches}`)
  return cask.replace(pattern, `$1${value}$2`)
}

/** church-hub.rb (next to this file) for one release: its version and DMG sha256s. */
export function renderCask(version: string, digests: DmgDigests): string {
  let cask = readFileSync(TEMPLATE, 'utf8')
  cask = replaceOnce(cask, /^(\s*version ")[^"]*(")$/m, version)
  cask = replaceOnce(
    cask,
    /^(\s*sha256 arm:\s+")[0-9a-f]{64}(",)$/m,
    digests.arm64,
  )
  cask = replaceOnce(cask, /^(\s*intel:\s+")[0-9a-f]{64}(")$/m, digests.x64)
  return cask
}
