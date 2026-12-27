import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

/**
 * The desktop app's file dialogs are the shell's own commands
 * (app/tauri/src/file_dialogs): saving one file, saving files into a folder,
 * and picking a path for the server. Pages open files through the webview's
 * own picker. So no window gets the dialog plugin or file writes: the remote
 * capability covers any page on any local port, and grants neither. Only the
 * main window (its bundled page) gets the commands here; the song and page
 * windows get them at startup, for the app server's port alone (tested in
 * file_dialogs/mod.rs).
 */
const capabilities = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../tauri/capabilities',
)

function permissionsOf(file: string): string[] {
  const { permissions } = JSON.parse(
    readFileSync(join(capabilities, file), 'utf8'),
  ) as { permissions: Array<string | { identifier: string }> }
  return permissions.map((p) => (typeof p === 'string' ? p : p.identifier))
}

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

test('the desktop app is named Church Hub, keeps church-hub where installs find it, and lets only its main window save files', async () => {
  await test.step('the app is Church Hub, its executable and data keep church-hub', () => {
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

  await test.step('the autostart entry keeps the name it had before the rename', () => {
    expect(read('src/autostart.rs')).toMatch(
      /tauri_plugin_autostart::Builder::new\(\)\.app_name\("church-hub"\)/,
    )
  })

  await test.step('the Windows installer updates a church-hub install in place', () => {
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

  await test.step('the signed macOS release names its files as CI and GitHub do', () => {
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
      // The README and Homebrew link the newest release by this name.
      latestDmg: 'church-hub-macos-arm64.dmg',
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

  await test.step('the main window may open the dialogs through the shell', () => {
    const main = permissionsOf('default.json')
    expect(main).toEqual(
      expect.arrayContaining([
        'allow-save-file-with-dialog',
        'allow-save-files-to-folder-with-dialog',
        'allow-pick-path-with-dialog',
      ]),
    )
    // Reading stays, for files dropped on the window or opened with the app.
    expect(main.filter((p) => /^dialog:|^fs:.*(write|mkdir)/.test(p))).toEqual(
      [],
    )
  })

  await test.step('pages on any local port get no file access', () => {
    const remote = permissionsOf('remote.json')
    expect(remote.filter((p) => /^(fs|dialog):/.test(p))).toEqual([])
    expect(remote.filter((p) => p.endsWith('-with-dialog'))).toEqual([])
  })

  await test.step('the phone app may save through its own dialog', () => {
    expect(permissionsOf('mobile.json')).toEqual(
      expect.arrayContaining(['dialog:allow-save', 'fs:allow-write-file']),
    )
  })
})
