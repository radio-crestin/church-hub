import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Mixing › Routing & FX › Console snapshots in the browser (CH-323): the
 * X Air's saved slots with the Console tag, Load behind a confirmation that
 * says a backup is kept, the loaded slot marked, the empty slots folded.
 */

test.describe.configure({ mode: 'serial' })

let emulator: Xr18Emulator

test.beforeAll(async ({ request }) => {
  emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
  const connected = await request.post('/api/mixing/connect', {
    data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
  })
  expect(connected.status()).toBe(200)
  const saved = await request.post('/api/mixing/console-snapshots/5/save', {
    data: { name: 'Morning', confirmed: true },
  })
  expect(saved.status(), await saved.text()).toBe(200)
})

test.afterAll(async ({ request }) => {
  await request.post('/api/mixing/disconnect')
  await emulator.close()
})

test('lists the console’s snapshots and loads one after asking', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.goto('/mixing?view=console&part=snapshots')
  const section = page.getByTestId('mixing-routing-fx-snapshots')
  await expect(section.getByTestId('mixer-tag')).toBeVisible()
  const row = page.getByTestId('mixing-console-snapshot-5')
  await expect(row).toContainText('Morning')
  await expect(
    page.getByTestId('mixing-console-snapshots-empty-toggle'),
  ).toContainText('63')

  // A load takes a moment (a backup, then the console's own recall): held
  // here, so its button is seen saying so.
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/mixing/console-snapshots/5/load', async (route) => {
    await held
    await route.continue()
  })
  const load = row.getByTestId('mixing-console-snapshot-5-load')
  await load.click()
  const dialog = page.getByTestId('mixing-console-snapshot-load-dialog')
  await expect(dialog).toContainText('backup')
  await dialog.getByRole('button', { name: 'Load' }).click()
  await expect(load).toHaveText('Loading…')
  await expect(load).toBeDisabled()
  release()
  await expect(load).toHaveText('Load')
  await expect(load).toBeEnabled()
  await expect(row).toHaveAttribute('data-last', 'true')
  await expect(page.getByTestId('mixing-console-snapshots-last')).toContainText(
    'Morning',
  )
})
