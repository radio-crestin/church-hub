/**
 * Creates the Android upload key, once, in the release keys folder; its
 * password goes to the Keychain and is never printed. Google Play keeps the
 * app's own signing key; this one only proves an upload comes from us.
 *
 * Usage, from app/: bun run mobile:android:key
 */
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { storeKeychainSecret } from './keychain'
import { run } from './run'
import {
  ANDROID_UPLOAD_ACCOUNT,
  updateVaultConfig,
  VAULT_DIR,
} from './signingVault'

const KEYSTORE = 'android-upload.jks'
const ALIAS = 'upload'
const keystorePath = join(VAULT_DIR, KEYSTORE)

if (existsSync(keystorePath)) {
  throw new Error(
    `${keystorePath} already exists: the upload key is made once and kept.`,
  )
}
mkdirSync(VAULT_DIR, { recursive: true, mode: 0o700 })
const password = randomBytes(24).toString('base64url')
storeKeychainSecret(ANDROID_UPLOAD_ACCOUNT, password)
const withPassword = { ...process.env, CH_KEY_PASSWORD: password }
const storeArgs = ['-keystore', keystorePath, '-alias', ALIAS]
const passwordArgs = ['-storepass:env', 'CH_KEY_PASSWORD']

run(
  'keytool',
  [
    '-genkeypair',
    ...storeArgs,
    ...passwordArgs,
    '-keypass:env',
    'CH_KEY_PASSWORD',
    '-storetype',
    'PKCS12',
    '-keyalg',
    'RSA',
    '-keysize',
    '4096',
    '-validity',
    '10000',
    '-dname',
    'CN=Church Hub, O=Bringes Technology SRL, C=RO',
  ],
  withPassword,
)
chmodSync(keystorePath, 0o600)
updateVaultConfig({ androidKeystore: KEYSTORE, androidKeyAlias: ALIAS })
run('keytool', ['-list', '-v', ...storeArgs, ...passwordArgs], withPassword)
console.log(`\nUpload key created: ${keystorePath} (password in the Keychain).`)
