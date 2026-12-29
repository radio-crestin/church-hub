import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Installing a plug-in from Mixing › Stream's effects browser (CH-295): an
 * administrator picks a .vst3 file, the browser lists it, and Manage
 * plug-ins shows it installed from Church Hub with the folders searched,
 * removes it after asking, and says a refused file in the person's words.
 * The fake audio engine lists the bundles in its folders without running them.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

test.describe('Mixing: installing a plug-in from the effects browser', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
  })

  test.afterAll(async ({ request }) => {
    const view = await tool<{ plugins: { id: string; removable?: true }[] }>(
      request,
      'host_fx_plugins',
    )
    for (const plugin of view.plugins.filter((p) => p.removable)) {
      await tool(request, 'host_fx_plugins', { uninstall: plugin.id })
    }
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    await request.post('/api/mixing/disconnect')
  })

  test('a .vst3 file installs, shows in the browser, and Manage plug-ins removes it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=stream')
    const plugins = page.getByTestId('hostfx-browser-plugins')
    await expect(plugins.getByTestId('hostfx-install-plugin')).toBeVisible({
      timeout: 15_000,
    })

    const chooser = page.waitForEvent('filechooser')
    await plugins.getByTestId('hostfx-install-plugin').click()
    await (await chooser).setFiles({
      name: 'E2E Gain.vst3',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('a single-file VST3'),
    })
    await expect(page.getByText('Installed: E2E Gain')).toBeVisible()
    await expect(
      plugins.getByTestId('hostfx-browser-vst3:E2E Gain'),
    ).toBeVisible()

    await plugins.getByTestId('hostfx-manage-plugins-open').click()
    await expect(page).toHaveURL(/\/settings\/mixing\/effects$/)
    const dialog = page.getByTestId('hostfx-manage-plugins')
    await expect(dialog).toContainText('Installed from Church Hub')
    const row = dialog.getByTestId('hostfx-own-plugin-vst3:E2E Gain')
    await expect(row).toContainText('E2E Gain')
    await expect(
      dialog.getByTestId('hostfx-plugin-folder').first(),
    ).toContainText('plugins')
    await expect(dialog).toContainText("Church Hub's folder")

    // Removing deletes files: it asks first.
    await row.getByTestId('hostfx-uninstall').click()
    await row.getByTestId('hostfx-uninstall-confirm').click()
    await expect(page.getByText('E2E Gain is removed.')).toBeVisible()
    await expect(row).toHaveCount(0)
    await expect(dialog).toContainText('None yet')
    await page.goto('/mixing?view=stream')
    await expect(plugins).toBeVisible()
    await expect(
      plugins.getByTestId('hostfx-browser-vst3:E2E Gain'),
    ).toHaveCount(0)
  })

  test('a file that isn’t a plug-in is refused in Romanian too', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing?view=stream')
    const plugins = page.getByTestId('hostfx-browser-plugins')
    await expect(plugins.getByTestId('hostfx-install-plugin')).toHaveText(
      'Instalează un plugin…',
      { timeout: 15_000 },
    )
    await plugins.getByTestId('hostfx-install-plugin-file').setInputFiles({
      name: 'note.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('not a plug-in'),
    })
    await expect(
      page.getByText(
        '„note.txt” nu e un plugin: alege un fișier .vst3 sau .clap, ori o arhivă .zip cu ele.',
      ),
    ).toBeVisible()
  })
})
