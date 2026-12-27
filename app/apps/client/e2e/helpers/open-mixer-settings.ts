import { expect, type Page } from '@playwright/test'

/** Opens the page of the mixer in use, in Settings › Mixing › Devices. */
export async function openMixerSettings(page: Page): Promise<void> {
  const res = await page.request.get('/api/mixing/consoles')
  const { consoles } = (await res.json()).data as {
    consoles: { id: string; active: boolean }[]
  }
  const active = consoles.find((mixer) => mixer.active)
  if (!active) throw new Error('no mixer is in use')
  await page.goto(`/settings/mixing/devices/${active.id}`)
  await expect(page.getByTestId('mixing-settings-mixer')).toBeVisible()
}
