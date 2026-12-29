import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openStrip } from './helpers/mixing-panes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Installing a plug-in in Settings › Mixing › Effects on this computer
 * (CH-295): an administrator picks a .vst3 file, "Add an effect" lists it and
 * leads back to where plug-ins are managed, which shows it installed from
 * Church Hub with the folders searched, removes it after asking, and says a
 * refused file in the person's words.
 * The fake audio engine lists the bundles in its folders without running them.
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 1, name: 'Plug-in Chain' }
const SLOT_ID = 'plug-in-chain'

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

test.describe('Mixing: installing a plug-in', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    await tool(request, 'host_fx_routing_apply', SLOT)
  })

  test.afterAll(async ({ request }) => {
    const view = await tool<{ plugins: { id: string; removable?: true }[] }>(
      request,
      'host_fx_plugins',
    )
    for (const plugin of view.plugins.filter((p) => p.removable)) {
      await tool(request, 'host_fx_plugins', { uninstall: plugin.id })
    }
    await tool(request, 'host_fx_routing_remove', { slotId: SLOT_ID })
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    await request.post('/api/mixing/disconnect')
  })

  test('a .vst3 file installs, is among the effects to add, and is removed where plug-ins are managed', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/mixing/effects')
    const manage = page.getByTestId('hostfx-manage-plugins')
    await expect(manage.getByTestId('hostfx-install-plugin')).toBeVisible({
      timeout: 15_000,
    })

    const chooser = page.waitForEvent('filechooser')
    await manage.getByTestId('hostfx-install-plugin').click()
    await (await chooser).setFiles({
      name: 'E2E Gain.vst3',
      mimeType: 'application/octet-stream',
      buffer: Buffer.from('a single-file VST3'),
    })
    await expect(page.getByText('Installed: E2E Gain')).toBeVisible()

    const plugins = page.getByTestId('hostfx-browser-plugins')
    const listed = plugins.getByTestId('hostfx-browser-vst3:E2E Gain')
    await page.goto('/mixing')
    await openStrip(page, 'ch/01')
    await page.getByTestId(`hostfx-add-to-${SLOT_ID}`).click()
    await expect(listed).toBeVisible()

    await plugins.getByTestId('hostfx-manage-plugins-open').click()
    await expect(page).toHaveURL(/\/settings\/mixing\/effects$/)
    await expect(manage).toContainText('Installed from Church Hub')
    const row = manage.getByTestId('hostfx-own-plugin-vst3:E2E Gain')
    await expect(row).toContainText('E2E Gain')
    await expect(
      manage.getByTestId('hostfx-plugin-folder').first(),
    ).toContainText('plugins')
    await expect(manage).toContainText("Church Hub's folder")

    // Removing deletes files: it asks first.
    await row.getByTestId('hostfx-uninstall').click()
    await row.getByTestId('hostfx-uninstall-confirm').click()
    await expect(page.getByText('E2E Gain is removed.')).toBeVisible()
    await expect(row).toHaveCount(0)
    await expect(manage).toContainText('None yet')
    await page.getByTestId(`hostfx-add-to-${SLOT_ID}`).click()
    await expect(plugins).toBeVisible()
    await expect(listed).toHaveCount(0)
  })

  test('a file that isn’t a plug-in is refused in Romanian too', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/mixing/effects')
    const manage = page.getByTestId('hostfx-manage-plugins')
    await expect(manage.getByTestId('hostfx-install-plugin')).toHaveText(
      'Instalează un plugin…',
      { timeout: 15_000 },
    )
    await manage.getByTestId('hostfx-install-plugin-file').setInputFiles({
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
