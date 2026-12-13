/**
 * The release keys folder on the release Mac: never inside a checkout, so no
 * key, password or certificate can reach the public repo. Its config.json
 * holds only identifiers; passwords live in the macOS Keychain.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const VAULT_DIR =
  process.env.CHURCH_HUB_SIGNING_DIR ?? join(homedir(), '.church-hub-signing')

const CONFIG_PATH = join(VAULT_DIR, 'config.json')

/** The Keychain account holding the Android upload key's password. */
export const ANDROID_UPLOAD_ACCOUNT = 'android-upload'

export type VaultConfig = {
  appleTeamId?: string
  ascKeyId?: string
  ascIssuerId?: string
  androidKeystore?: string
  androidKeyAlias?: string
}

export function readVaultConfig(): VaultConfig {
  if (!existsSync(CONFIG_PATH)) return {}
  return JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as VaultConfig
}

export function updateVaultConfig(changes: VaultConfig): void {
  mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 })
  const config = { ...readVaultConfig(), ...changes }
  writeFileSync(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, {
    mode: 0o600,
  })
}

export function requireSetting<K extends keyof VaultConfig>(
  key: K,
  howToSet: string,
): NonNullable<VaultConfig[K]> {
  const value = readVaultConfig()[key]
  if (!value) throw new Error(`${CONFIG_PATH} has no ${key}. ${howToSet}`)
  return value as NonNullable<VaultConfig[K]>
}
