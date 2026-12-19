/**
 * The keys a signed macOS build uses, all on the release Mac and none in a
 * checkout: the Developer ID identity in the login Keychain, the App Store
 * Connect API key Tauri and notarytool notarize with, and the updater's
 * minisign key. Handed to the tools through the environment only.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

import { requireSetting } from '../mobile/signingVault'

const UPDATER_KEY = join(homedir(), '.tauri', 'church-hub-updater.key')

export type NotaryKey = { keyId: string; issuer: string; keyPath: string }

export function notaryKey(): NotaryKey {
  const keyId = requireSetting(
    'ascKeyId',
    'Run: bun run mobile:set ascKeyId <key id>',
  )
  const issuer = requireSetting(
    'ascIssuerId',
    'Run: bun run mobile:set ascIssuerId <issuer id>',
  )
  const keyPath = join(
    homedir(),
    '.appstoreconnect',
    'private_keys',
    `AuthKey_${keyId}.p8`,
  )
  if (!existsSync(keyPath))
    throw new Error(`No App Store Connect key at ${keyPath}.`)
  return { keyId, issuer, keyPath }
}

/** "Developer ID Application: <company> (<team>)", as the Keychain names it. */
export function developerIdIdentity(): string {
  const teamId = requireSetting(
    'appleTeamId',
    'Run: bun run mobile:set appleTeamId <team id>',
  )
  const identities = execFileSync(
    'security',
    ['find-identity', '-v', '-p', 'codesigning'],
    { stdio: ['ignore', 'pipe', 'pipe'], timeout: 10_000 },
  ).toString()
  const identity = identities.match(
    new RegExp(`"(Developer ID Application: [^"]*\\(${teamId}\\))"`),
  )?.[1]
  if (!identity) {
    throw new Error(
      `No "Developer ID Application" identity of team ${teamId} in the Keychain.`,
    )
  }
  return identity
}

/** Without a notary key, Tauri signs and skips notarization. */
export function macosSigningEnv(identity: string, notary: NotaryKey | null) {
  if (!existsSync(UPDATER_KEY))
    throw new Error(`No updater signing key at ${UPDATER_KEY}.`)
  return {
    APPLE_SIGNING_IDENTITY: identity,
    ...(notary && {
      APPLE_API_KEY: notary.keyId,
      APPLE_API_ISSUER: notary.issuer,
      APPLE_API_KEY_PATH: notary.keyPath,
    }),
    TAURI_SIGNING_PRIVATE_KEY: UPDATER_KEY,
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: readFileSync(
      `${UPDATER_KEY}.password`,
      'utf8',
    ).trim(),
  }
}
