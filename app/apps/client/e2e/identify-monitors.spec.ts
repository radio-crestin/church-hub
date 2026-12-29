import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * Settings → Screens → "Identify" opens a plate window on every display
 * (T-166). On the Adunare PC the badge windows showed the app's start-up
 * error, "get_server_config not allowed by ACL", instead of a number: the
 * capability for windows loading the app from the sidecar left them out.
 */

test('every window that loads the app from the sidecar may run its commands', () => {
  // The desktop shell refuses a window the remote capability does not name,
  // and the window shows the start-up error instead of its page (CH-138,
  // T-166). Every window but the main one loads from the sidecar.
  const capabilities = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../../tauri/capabilities',
  )
  const webviews = (file: string): string[] =>
    JSON.parse(readFileSync(join(capabilities, file), 'utf8')).webviews
  const remote = webviews('remote.json')
  expect(remote).toContain('monitor-badge-*')
  for (const label of webviews('default.json')) {
    if (label !== 'main') expect(remote).toContain(label)
  }
})
