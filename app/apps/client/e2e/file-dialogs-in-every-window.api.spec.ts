import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * Every desktop window that shows the app's pages, and the phone app, may
 * save through the native dialog. Song and page windows load the app from the
 * local server, so the remote capability is theirs: without the dialog and fs
 * permissions there, "Export as PDF" in a song window failed with
 * "dialog.save not allowed".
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

test.describe('File dialogs in every app window', () => {
  for (const file of ['default.json', 'remote.json', 'mobile.json']) {
    test(`${file} lets its windows save a file`, () => {
      expect(permissionsOf(file)).toEqual(
        expect.arrayContaining(['dialog:allow-save', 'fs:allow-write-file']),
      )
    })
  }

  test('song and page windows can open a file too', () => {
    expect(permissionsOf('remote.json')).toEqual(
      expect.arrayContaining([
        'dialog:allow-open',
        'fs:allow-read-file',
        'fs:allow-read-text-file',
        'fs:allow-write-text-file',
      ]),
    )
  })
})
