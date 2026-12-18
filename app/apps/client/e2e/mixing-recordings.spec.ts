import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The Recordings view (Mixing › Recordings) on the practice mixer: record
 * through the Record panel (changing the USB routing), watch the live
 * meters, add a note, stop, open the recording in the player with its 32
 * lanes, play it through the console with a track muted, rename, delete.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

interface Recording {
  id: string
  name: string
  status: string
  notes: { text: string }[]
}

async function recordingNamed(request: APIRequestContext, name: string) {
  const { recordings } = await tool<{ recordings: Recording[] }>(
    request,
    'recording_list',
  )
  return recordings.find((r) => r.name === name)
}

interface Playback {
  status: string
  tracks: { index: number; mute: boolean }[]
}

async function playback(request: APIRequestContext) {
  return (await tool<{ playback: Playback | null }>(request, 'playback_status'))
    .playback
}

/** How many of a canvas's pixels are clearly green: the `meter` colour. */
async function greenInk(page: Page, testId: string): Promise<number> {
  return page
    .getByTestId(testId)
    .locator('canvas')
    .evaluate((node) => {
      const canvas = node as HTMLCanvasElement
      const { data } = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
        if (g > r + 40 && g > b + 20) count++
      }
      return count
    })
}

test.describe('Mixing: the Recordings view', () => {
  const name = `Sunday ${Date.now()}`
  const renamed = `${name} (rehearsal)`

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    // Nothing left running by another spec on this server.
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/tools/recording_stop', { data: {} })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/disconnect')
  })

  test('records, plays back, renames and deletes a recording', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const view = page.getByTestId('mixing-recordings')
    await expect(view).toBeVisible()

    // Record through the panel, applying the routing it shows.
    await page.getByTestId('mixing-recordings-record').click()
    const panel = page.getByTestId('mixing-recordings-record-panel')
    await expect(panel).toBeVisible()
    await expect(
      panel.getByTestId('mixing-recordings-routing-changes'),
    ).toBeVisible()
    await page.getByTestId('mixing-recordings-record-name').fill(name)
    await page.getByTestId('mixing-recordings-record-apply').click()

    // The live strip: one meter per track, drawing the band's levels.
    const live = page.getByTestId('mixing-recordings-live')
    await expect(live).toBeVisible({ timeout: 20_000 })
    await expect(panel).toBeHidden()
    await expect(
      live.locator('[data-testid^="mixing-recordings-meter-"]'),
    ).toHaveCount(32)
    await expect
      .poll(() => greenInk(page, 'mixing-recordings-meter-1'), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0)

    // A note at this moment.
    await page
      .getByTestId('mixing-recordings-live-note')
      .fill('Snare mic swapped')
    await page.getByTestId('mixing-recordings-live-note').press('Enter')
    await expect
      .poll(async () => (await recordingNamed(request, name))?.notes.length)
      .toBe(1)

    await page.waitForTimeout(2000)
    await page.getByTestId('mixing-recordings-live-stop').click()
    await expect(live).toBeHidden({ timeout: 20_000 })

    // Its row, opened in the player with a lane per track.
    const recording = (await recordingNamed(request, name))!
    expect(recording.status).toBe('done')
    const row = page.getByTestId(`mixing-recordings-row-${recording.id}`)
    await expect(row).toContainText(name)
    await row.locator('button[aria-pressed]').click()
    const player = page.getByTestId('mixing-recordings-player')
    await expect(player).toBeVisible()
    await expect(
      player.locator('[data-testid^="mixing-recordings-lane-"]'),
    ).toHaveCount(32)
    await expect(player.getByText('Snare mic swapped')).toBeVisible()

    // Play through the console, mute a track while it plays, stop.
    await page.getByTestId('mixing-recordings-play').click()
    await expect
      .poll(async () => (await playback(request))?.status)
      .toBe('playing')
    await page.getByTestId('mixing-recordings-mute-3').click()
    await expect(page.getByTestId('mixing-recordings-mute-3')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect
      .poll(
        async () =>
          (await playback(request))?.tracks.find((t) => t.index === 3)?.mute,
      )
      .toBe(true)
    await page.getByTestId('mixing-recordings-stop').click()
    await expect.poll(() => playback(request)).toBeNull()

    // Rename from the row's menu.
    await page.getByTestId(`mixing-recordings-menu-${recording.id}`).click()
    await page.getByTestId('mixing-recordings-menu-rename').click()
    const field = page.getByTestId('mixing-recordings-rename')
    await field.fill(renamed)
    await field.press('Enter')
    await expect(row).toContainText(renamed)
    expect((await recordingNamed(request, renamed))?.id).toBe(recording.id)

    // Delete asks first, then the row is gone.
    await page.getByTestId(`mixing-recordings-menu-${recording.id}`).click()
    await page.getByTestId('mixing-recordings-menu-delete').click()
    const confirm = page.getByTestId('mixing-recordings-delete-confirm')
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(row).toHaveCount(0)
    expect(await recordingNamed(request, renamed)).toBeUndefined()
  })

  test('Import opens in a modal whose browser goes up to the top of the disk', async ({
    page,
  }) => {
    test.skip(process.platform === 'win32', 'Windows paths start at a drive')
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const open = page.getByTestId('mixing-recordings-import')
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Import' })
    await expect(dialog).toBeVisible()
    // Modal: the page behind it is inert.
    expect(await dialog.evaluate((d) => d.matches(':modal'))).toBe(true)
    const crumbs = dialog.getByRole('navigation', { name: 'Folder' })
    await crumbs.getByRole('button', { name: '/', exact: true }).click()
    await expect(crumbs.getByRole('button')).toHaveCount(1)
    await expect(
      page.getByTestId('mixing-recordings-import-entries'),
    ).toContainText(process.platform === 'darwin' ? 'Users' : 'home')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
  })
})
