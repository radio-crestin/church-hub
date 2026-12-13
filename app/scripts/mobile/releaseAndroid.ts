/**
 * Builds the Android App Bundle for Google Play and signs it with the upload
 * key from the release keys folder; the password comes from the Keychain
 * through the environment, never a file in the checkout.
 *
 * Usage, from app/: bun run mobile:android:release
 */
import { copyFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { androidEnv } from './androidEnv'
import { appVersion } from './appVersion'
import { readKeychainSecret } from './keychain'
import { run, TAURI_DIR } from './run'
import {
  ANDROID_UPLOAD_ACCOUNT,
  requireSetting,
  VAULT_DIR,
} from './signingVault'

const GEN = join(TAURI_DIR, 'gen', 'android')
const BUILT = join(
  GEN,
  'app/build/outputs/bundle/universalRelease/app-universal-release.aab',
)
const MAKE_KEY = 'Run `bun run mobile:android:key` first.'

const env = androidEnv()
const jarsigner = join(env.JAVA_HOME ?? '', 'bin', 'jarsigner')
const keystore = join(VAULT_DIR, requireSetting('androidKeystore', MAKE_KEY))
const alias = requireSetting('androidKeyAlias', MAKE_KEY)

if (!existsSync(GEN)) run('bunx', ['tauri', 'android', 'init', '--ci'], env)
run('bunx', ['tauri', 'android', 'build', '--aab', '--ci'], env)

const signed = join(GEN, `church-hub-${appVersion()}.aab`)
copyFileSync(BUILT, signed)
run(
  jarsigner,
  [
    '-sigalg',
    'SHA256withRSA',
    '-digestalg',
    'SHA-256',
    '-keystore',
    keystore,
    '-storepass:env',
    'CH_KEY_PASSWORD',
    signed,
    alias,
  ],
  { ...env, CH_KEY_PASSWORD: readKeychainSecret(ANDROID_UPLOAD_ACCOUNT) },
)
run(jarsigner, ['-verify', signed], env)
console.log(`\nSigned for Google Play: ${signed}`)
