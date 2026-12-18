import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * The desktop app is named Church Hub (menu bar, Dock, installers); up to
 * v0.1.109 it was church-hub. Installed copies must take the update in
 * place, so everything they are found by keeps the old name: the
 * identifier and data folders, the executable, the autostart entry, and on
 * Windows the install a new installer takes over (docs/auto-update.md, "The
 * rename to Church Hub").
 */

const APP_DIR = fileURLToPath(new URL('../../..', import.meta.url))
const TAURI_DIR = join(APP_DIR, 'tauri')

const read = (file: string) => readFileSync(join(TAURI_DIR, file), 'utf8')
const readJson = (file: string) => JSON.parse(read(file))

/** A macro's body in the installer hooks. */
function nsisMacro(name: string): string {
  const body = read('windows/hooks.nsh').match(
    new RegExp(`!macro ${name}\\b[^\\n]*\\n([\\s\\S]*?)!macroend`),
  )?.[1]
  if (!body) throw new Error(`no ${name} macro in hooks.nsh`)
  return body
}

test.describe('Desktop app name', () => {
  test('the app is Church Hub, its executable and data keep church-hub', () => {
    const conf = readJson('tauri.conf.json')
    expect(conf.productName).toBe('Church Hub')
    expect(conf.mainBinaryName).toBe('church-hub')
    expect(conf.identifier).toBe('com.church-hub')
    expect(conf.bundle.externalBin).toEqual([
      'bin/church-hub-sidecar',
      'bin/church-hub-ffmpeg',
      'bin/church-hub-audio',
      'bin/church-hub-plugin-host',
    ])
  })

  test('the autostart entry keeps the name it had before the rename', () => {
    expect(read('src/lib.rs')).toMatch(
      /tauri_plugin_autostart::Builder::new\(\)\.app_name\("church-hub"\)/,
    )
  })

  test('the Windows installer updates a church-hub install in place', () => {
    expect(read('windows/hooks.nsh')).toContain(
      '!define CH_FORMER_NAME "church-hub"',
    )
    // Into the old folder before any file is copied...
    expect(nsisMacro('NSIS_HOOK_PREINSTALL').trim()).toMatch(
      /^!insertmacro CH_ADOPT_FORMER_INSTALL\n/,
    )
    // ...then the old Add/Remove Programs entry and shortcuts go.
    expect(nsisMacro('NSIS_HOOK_POSTINSTALL')).toContain(
      '!insertmacro CH_RETIRE_FORMER_INSTALL',
    )
    expect(nsisMacro('CH_RETIRE_FORMER_INSTALL')).toContain(
      'DeleteRegKey SHCTX "${CH_FORMER_UNINSTKEY}"',
    )
    // The install folder has a space now: the open command quotes the path.
    expect(nsisMacro('NSIS_HOOK_POSTINSTALL')).not.toMatch(
      /"\$INSTDIR\\church-hub\.exe/,
    )
  })

  test('the signed macOS release names its files as CI and GitHub do', () => {
    const script = `
      import { MACOS_TARGETS, macosAssetNames, macosBundleFiles } from './scripts/release/macosTargets'
      const arm = MACOS_TARGETS.find((target) => target.arch === 'arm64')
      console.log(JSON.stringify({
        assets: macosAssetNames(arm, '1.2.3'),
        bundle: macosBundleFiles(arm, '1.2.3'),
      }))`
    const names = JSON.parse(
      execFileSync('bun', ['--eval', script], {
        cwd: APP_DIR,
        stdio: 'pipe',
        timeout: 30_000,
      }).toString(),
    )
    expect(names.assets).toEqual({
      versionedDmg: 'church-hub-macos-arm64-v-1.2.3.dmg',
      dmg: 'Church.Hub_1.2.3_aarch64.dmg',
      updater: 'Church.Hub_1.2.3_aarch64.app.tar.gz',
      updaterSignature: 'Church.Hub_1.2.3_aarch64.app.tar.gz.sig',
    })
    expect(names.bundle).toEqual({
      app: join('macos', 'Church Hub.app'),
      updater: join('macos', 'Church Hub.app.tar.gz'),
      dmg: join('dmg', 'Church Hub_1.2.3_aarch64.dmg'),
    })
  })
})
