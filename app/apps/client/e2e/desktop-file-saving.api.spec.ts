import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * Saving a file from the desktop app goes through the shell's own
 * save_file_with_dialog command (app/tauri/src/save_file.rs), never the
 * dialog or fs plugin. The remote capability covers any page on any local
 * port, so it must grant neither: only the main window (its bundled page)
 * gets the command here; the song and page windows get it at startup, for
 * the app server's port alone (tested in save_file.rs).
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
  test('the main window may save through the shell', () => {
    expect(permissionsOf('default.json')).toContain(
      'allow-save-file-with-dialog',
    )
  })

  test('pages on any local port get no file access', () => {
    const remote = permissionsOf('remote.json')
    expect(remote.filter((p) => /^(fs|dialog):/.test(p))).toEqual([])
    expect(remote).not.toContain('allow-save-file-with-dialog')
  })

  test('the phone app may save through its own dialog', () => {
    expect(permissionsOf('mobile.json')).toEqual(
      expect.arrayContaining(['dialog:allow-save', 'fs:allow-write-file']),
    )
  })
})
