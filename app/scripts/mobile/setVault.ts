/**
 * Saves one identifier in the release keys folder's config.json, e.g.
 * `bun run mobile:set ascIssuerId <id>`. Passwords never go here.
 */
import {
  readVaultConfig,
  updateVaultConfig,
  type VaultConfig,
} from './signingVault'

const [key, value] = process.argv.slice(2) as [keyof VaultConfig, string]
const known: (keyof VaultConfig)[] = [
  'appleTeamId',
  'ascKeyId',
  'ascIssuerId',
  'androidKeystore',
  'androidKeyAlias',
]
if (!known.includes(key) || !value) {
  throw new Error(`Usage: bun run mobile:set <${known.join('|')}> <value>`)
}
updateVaultConfig({ [key]: value })
console.log(readVaultConfig())
