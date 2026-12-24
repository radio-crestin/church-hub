import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  aiMixingBroadcast,
  aiMixingEngine,
  installAiMixing,
  removeAiMixing,
} from './helpers/ai-mixing-setup'
import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Import from AI Mixing on the broadcast mix's desk (CH-381): what was found
 * is shown before anything changes; Import brings it and says so with an
 * Undo, which brings back what was here; without AI Mixing on this computer
 * the window says which files to take from the other one and takes them; on
 * a phone everything in it is at least 44px and fits.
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

const DESK = '/mixing?view=stream&place=broadcast'

test.describe('Mixing: Import from AI Mixing', () => {
  test.beforeAll(async ({ request }) => {
    removeAiMixing()
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok(), await res.text()).toBe(true)
    await tool(request, 'broadcast_enable', { enabled: false })
    const { config } = await tool<{ config: object }>(request, 'broadcast_get')
    await tool(request, 'broadcast_apply', {
      label: 'Own setup',
      config: {
        ...config,
        channels: [{ name: 'Mine', source: 1 }],
        profiles: [],
        rules: { scenes: {}, modes: {} },
        detect: {
          ...(config as { detect: object }).detect,
          speech: [],
          team: [],
          room: [],
        },
      },
    })
  })

  test.beforeEach(({ page }) => setAppLanguage(page, 'en'))
  test.afterAll(() => removeAiMixing())

  test('shows what comes, brings it with one press and takes it back with one Undo', async ({
    page,
  }) => {
    installAiMixing()
    await page.goto(DESK)
    const desk = page.getByTestId('broadcast-view')
    await expect(desk.getByTestId('broadcast-strip-0')).toContainText('Mine')
    await page.getByTestId('broadcast-open-import').click()

    const channels = page.getByTestId('broadcast-import-channels')
    await expect(channels.getByRole('listitem')).toHaveCount(3)
    await expect(channels).toContainText('Pastor')
    await expect(channels).toContainText('USB 9')
    await expect(page.getByTestId('broadcast-import-facts')).toContainText(
      'Sermon',
    )
    await expect(page.getByTestId('broadcast-import-left')).toContainText(
      'An installed VST3 plug-in on Pastor',
    )
    await expect(page.getByTestId('broadcast-import-left')).toContainText(
      'was set to listen to Speech, but AI Mixing does that only on channels',
    )
    await expect(page.getByTestId('broadcast-import-replaces')).toContainText(
      '1 channel',
    )

    await page.getByTestId('broadcast-import-apply').click()
    await expect(page.getByTestId('broadcast-import')).toBeHidden()
    await expect(desk.getByTestId('broadcast-strip-0')).toContainText('Pastor')
    await page
      .getByText('Imported 3 channels from AI Mixing')
      .locator('..')
      .getByRole('button', { name: 'Undo' })
      .click()
    await expect(desk.getByTestId('broadcast-strip-0')).toContainText('Mine')
  })

  test.describe('on a phone', () => {
    // A touch screen: controls take their 44px targets.
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('takes the files from another computer, with nothing cut off', async ({
      page,
    }) => {
      removeAiMixing()
      await page.goto(DESK)
      await page.getByTestId('broadcast-open-import').click()
      await expect(page.getByTestId('broadcast-import-missing')).toContainText(
        'audio-engine.json',
      )
      const choose = page.getByTestId('broadcast-import-choose')
      expect((await choose.boundingBox())?.height).toBeGreaterThanOrEqual(44)

      const json = (name: string, value: object) => ({
        name,
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(value)),
      })
      const files = page.getByTestId('broadcast-import-files')
      await files.setInputFiles([json('songs.json', { songs: [] })])
      await expect(page.getByTestId('broadcast-import-error')).toContainText(
        '"songs.json" isn\'t one of the two files',
      )
      await files.setInputFiles([
        json('broadcast.json', aiMixingBroadcast()),
        json('audio-engine.json', aiMixingEngine()),
      ])
      await expect(page.getByTestId('broadcast-import-preview')).toContainText(
        'From broadcast.json, audio-engine.json',
      )
      const dialog = page.getByTestId('broadcast-import')
      expect(
        await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
        'nothing runs off its side',
      ).toBeLessThanOrEqual(0)
      const apply = page.getByTestId('broadcast-import-apply')
      await expect(apply).toBeEnabled()
      expect((await apply.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    })
  })
})
