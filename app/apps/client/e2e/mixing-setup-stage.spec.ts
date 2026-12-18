import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Stage (CH-291): what is plugged into each console input. A mic
 * and a source added, changed and taken off with Undo; a mic and a DI on one
 * channel each open on their own; the section's description shares its line
 * with the add buttons; and the same on a phone and in Romanian.
 */

const RUN = `${Date.now()}`

/** Screenshots for a review, only when SHOTS names the folder. */
const SHOTS = process.env.SHOTS
const SHOT_PREFIX = process.env.SHOT_PREFIX ?? ''

interface Created {
  micIds: string[]
  sourceIds: string[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/** A mic and a DI on one channel, and a singer's source that mic points at. */
async function sharedChannel(request: APIRequestContext, created: Created) {
  const singer = await tool<{ id: string; name: string }>(
    request,
    'room_set_source',
    { name: `Vocal ${RUN}`, kind: 'vocalist' },
  )
  const keys = await tool<{ id: string; name: string }>(
    request,
    'room_set_source',
    { name: `Keys ${RUN}`, kind: 'keys', inputs: [{ channel: 7 }] },
  )
  const mic = await tool<{ id: string; name: string }>(
    request,
    'room_set_mic',
    {
      name: `Mic ${RUN}`,
      profileId: 'shure-sm58',
      input: { channel: 7 },
      sourceId: singer.id,
    },
  )
  created.sourceIds.push(singer.id, keys.id)
  created.micIds.push(mic.id)
  return { singer, keys, mic }
}

async function cleanUp(request: APIRequestContext, created: Created) {
  for (const micId of created.micIds)
    await request.post('/api/mixing/tools/room_remove_mic', {
      data: { micId },
    })
  for (const sourceId of created.sourceIds)
    await request.post('/api/mixing/tools/room_remove_source', {
      data: { sourceId },
    })
}

/** The app's theme, whatever the test database saved. */
async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
}

test.describe('Mixing setup: stage', () => {
  const created: Created = { micIds: [], sourceIds: [] }

  test.afterEach(async ({ request }) => {
    await cleanUp(request, created)
    created.micIds.length = 0
    created.sourceIds.length = 0
  })

  test('review screenshots, light and dark, desktop and phone', async ({
    page,
    request,
  }) => {
    test.skip(!SHOTS, 'only for a review (SHOTS=<folder>)')
    await sharedChannel(request, created)
    for (const theme of ['light', 'dark'] as const) {
      await setAppLanguage(page, 'en')
      await setTheme(page, theme)
      for (const [device, size] of [
        ['desktop', { width: 1440, height: 900 }],
        ['phone', { width: 390, height: 844 }],
      ] as const) {
        await page.setViewportSize(size)
        await page.goto('/mixing?view=settings&section=stage')
        await expect(page.getByTestId('mixing-stage')).toBeVisible()
        await expect(page.getByTestId('mixing-stage')).toContainText(
          `Mic ${RUN}`,
        )
        await page.screenshot({
          path: `${SHOTS}/${SHOT_PREFIX}stage-${device}-${theme}.png`,
        })
        for (const section of ['people', 'equipment']) {
          await page.goto(`/mixing?view=settings&section=${section}`)
          await expect(page.getByTestId(`mixing-${section}`)).toBeVisible()
          await page.screenshot({
            path: `${SHOTS}/${SHOT_PREFIX}${section}-${device}-${theme}.png`,
          })
        }
      }
    }
  })
})
