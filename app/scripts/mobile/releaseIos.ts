/**
 * Builds the iOS app for App Store Connect, signed for the Bringes team by
 * Xcode's automatic signing with the App Store Connect API key, and with
 * --upload sends it to TestFlight (altool --upload-package). The key stays in
 * ~/.appstoreconnect/private_keys, where altool also looks for it.
 *
 * Usage, from app/: bun run mobile:ios:release [-- --upload]
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { run, TAURI_DIR } from './run'
import { requireSetting } from './signingVault'

const STORE_ID = 'ro.radiocrestin.churchhub'
const GEN = join(TAURI_DIR, 'gen', 'apple')
const IPA = join(GEN, 'build', 'arm64', 'church-hub.ipa')
const FIND_ISSUER =
  'Copy the Issuer ID from App Store Connect › Users and Access › Integrations › App Store Connect API, then run: bun run mobile:set ascIssuerId <id>'

const keyId = requireSetting(
  'ascKeyId',
  'Run: bun run mobile:set ascKeyId <key id>',
)
const issuer = requireSetting('ascIssuerId', FIND_ISSUER)
const keyPath = join(
  homedir(),
  '.appstoreconnect',
  'private_keys',
  `AuthKey_${keyId}.p8`,
)
if (!existsSync(keyPath))
  throw new Error(`No App Store Connect key at ${keyPath}.`)

const projectFile = join(GEN, 'project.yml')
if (
  existsSync(projectFile) &&
  !readFileSync(projectFile, 'utf8').includes(STORE_ID)
) {
  throw new Error(
    `${GEN} was generated for another app ID: delete it, then run this again.`,
  )
}
const env = {
  ...process.env,
  APPLE_API_KEY: keyId,
  APPLE_API_ISSUER: issuer,
  APPLE_API_KEY_PATH: keyPath,
}
if (!existsSync(GEN)) run('bunx', ['tauri', 'ios', 'init', '--ci'], env)
run(
  'bunx',
  ['tauri', 'ios', 'build', '--export-method', 'app-store-connect', '--ci'],
  env,
)
console.log(`\nBuilt for App Store Connect: ${IPA}`)

if (process.argv.includes('--upload')) {
  // --upload-package, as Xcode 27's altool documents it: --upload-app is
  // deprecated there.
  run('xcrun', [
    'altool',
    '--upload-package',
    IPA,
    '--api-key',
    keyId,
    '--api-issuer',
    issuer,
  ])
}
