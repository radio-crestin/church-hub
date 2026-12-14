import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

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

test.describe('Saving files from the desktop app', () => {
  test('the main window may open the dialogs through the shell', () => {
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

  test('pages on any local port get no file access', () => {
    const remote = permissionsOf('remote.json')
    expect(remote.filter((p) => /^(fs|dialog):/.test(p))).toEqual([])
    expect(remote.filter((p) => p.endsWith('-with-dialog'))).toEqual([])
  })

  test('the phone app may save through its own dialog', () => {
    expect(permissionsOf('mobile.json')).toEqual(
      expect.arrayContaining(['dialog:allow-save', 'fs:allow-write-file']),
    )
  })
})
