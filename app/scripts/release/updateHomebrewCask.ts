/** biome-ignore-all lint/suspicious/noConsole: release script output */
/**
 * Points the Homebrew cask (`brew install --cask radio-crestin/tap/church-hub`)
 * at a release: renders homebrew/church-hub.rb with its version and the
 * sha256 of both Macs' signed DMGs, and commits it to the tap
 * (radio-crestin/homebrew-tap, Casks/church-hub.rb). `scripts/release.sh
 * promote` runs it with --check before making the release Latest, and
 * without once it is: the cask follows what the in-app updater offers, never
 * a pre-release. --check only checks the release's DMGs are the signed ones,
 * and changes nothing.
 *
 * Usage, from app/: bun run release:homebrew -- v0.1.115 [--check]
 */

import { pushCask, TAP_REPO } from './homebrew/pushCask'
import { renderCask } from './homebrew/renderCask'
import { signedDmgDigests } from './homebrew/signedDmgDigests'

const tag = process.argv[2] ?? ''
const check = process.argv.includes('--check')
if (!/^v\d+\.\d+\.\d+$/.test(tag))
  throw new Error('Usage: release:homebrew -- v<x.y.z> [--check]')
const version = tag.slice(1)

const cask = renderCask(version, signedDmgDigests(tag, version))
if (check) {
  console.log(`${tag}'s macOS DMGs are the signed ones: the cask can take it.`)
} else if (pushCask(cask, version)) {
  console.log(`${TAP_REPO}'s church-hub cask is now ${version}.`)
} else {
  console.log(`${TAP_REPO}'s church-hub cask is already ${version}.`)
}
