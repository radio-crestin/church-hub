import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { englishWordsIn } from './helpers/english-words'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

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

/** The stage's mic or source by name. */
async function stageItem(
  request: APIRequestContext,
  kind: 'mics' | 'sources',
  name: string,
) {
  const stage = await tool<Record<typeof kind, { id: string; name: string }[]>>(
    request,
    'stage_get',
  )
  const item = stage[kind].find((i) => i.name === name)
  if (!item) throw new Error(`${name} is not on the stage`)
  return item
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
    await resetPracticeMixer(request)
  })

  test('a mic and a source added, changed, and taken off with Undo', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    await page.goto('/mixing?view=settings&section=stage')
    const stage = page.getByTestId('mixing-stage')
    await expect(stage).toContainText('Names, gain and 48V')

    // A mic on channel 13.
    await page.getByTestId('mixing-stage-add-mic').click()
    const micEditor = page.getByTestId('mixing-stage-mic-editor')
    await micEditor.getByTestId('mixing-stage-mic-name').fill(`Ana ${RUN}`)
    await micEditor
      .getByTestId('mixing-stage-mic-model')
      .selectOption('shure-sm58')
    await micEditor.getByTestId('mixing-stage-mic-input').selectOption('13')
    await micEditor.getByTestId('mixing-stage-mic-save').click()
    await expect(micEditor).toHaveCount(0)
    const mic = await stageItem(request, 'mics', `Ana ${RUN}`)
    created.micIds.push(mic.id)
    const micItem = page.getByTestId(`mixing-stage-item-mic-${mic.id}`)
    await expect(
      page.getByTestId('mixing-stage-row-ch-13').getByRole('button', {
        name: `SM58 · Ana ${RUN}`,
      }),
    ).toBeVisible()

    // A bass amp DI'd into channel 14.
    await page.getByTestId('mixing-stage-add-source').click()
    const sourceEditor = page.getByTestId('mixing-stage-source-editor')
    await sourceEditor
      .getByTestId('mixing-stage-source-name')
      .fill(`Bas ${RUN}`)
    await sourceEditor
      .getByTestId('mixing-stage-source-kind')
      .selectOption('bass-amp')
    await sourceEditor
      .getByTestId('mixing-stage-source-input')
      .selectOption('14')
    await sourceEditor.getByTestId('mixing-stage-source-save').click()
    await expect(sourceEditor).toHaveCount(0)
    const source = await stageItem(request, 'sources', `Bas ${RUN}`)
    created.sourceIds.push(source.id)
    await expect(
      page
        .getByTestId('mixing-stage-row-ch-14')
        .getByTestId(`mixing-stage-item-source-${source.id}`),
    ).toHaveText(`Bas ${RUN} (DI)`)

    // Renamed.
    await micItem.click()
    await expect(micItem).toHaveAttribute('aria-pressed', 'true')
    await micEditor.getByTestId('mixing-stage-mic-name').fill(`Ana lead ${RUN}`)
    await micEditor.getByTestId('mixing-stage-mic-save').click()
    await expect(micItem).toHaveText(`SM58 · Ana lead ${RUN}`)

    // Taken off at once, back with Undo.
    await micItem.click()
    await micEditor.getByTestId('mixing-stage-mic-remove').click()
    await expect(page.getByTestId('mixing-stage-removed')).toContainText(
      `Ana lead ${RUN}`,
    )
    await expect(micItem).toHaveCount(0)
    await page.getByTestId('mixing-stage-undo').click()
    await expect(micItem).toHaveText(`SM58 · Ana lead ${RUN}`)
    await expect(page.getByTestId('mixing-stage-removed')).toHaveCount(0)
    await expect(page.getByTestId('mixing-stage-remove-failed')).toHaveCount(0)
  })

  test('a mic and a DI on one channel, and the source the mic points at, each open on their own', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    const { singer, keys, mic } = await sharedChannel(request, created)
    await page.goto('/mixing?view=settings&section=stage')
    const row = page.getByTestId('mixing-stage-row-ch-7')
    await expect(row).toContainText('Two things are wired to this input')
    // The server's English list of conflicts is not shown: the row says it.
    await expect(page.getByTestId('mixing-stage')).not.toContainText(
      'are both on',
    )

    const micItem = row.getByTestId(`mixing-stage-item-mic-${mic.id}`)
    const keysItem = row.getByTestId(`mixing-stage-item-source-${keys.id}`)
    const singerItem = row.getByTestId(`mixing-stage-item-source-${singer.id}`)
    await expect(singerItem).toHaveText(`${singer.name} via ${mic.name}`)

    await micItem.click()
    await expect(page.getByTestId('mixing-stage-mic-name')).toHaveValue(
      mic.name,
    )
    await keysItem.click()
    await expect(page.getByTestId('mixing-stage-source-name')).toHaveValue(
      keys.name,
    )
    await expect(keysItem).toHaveAttribute('aria-pressed', 'true')
    await expect(micItem).toHaveAttribute('aria-pressed', 'false')
    await singerItem.click()
    await expect(page.getByTestId('mixing-stage-source-name')).toHaveValue(
      singer.name,
    )

    // The DI comes off the shared channel, and back with Undo.
    await keysItem.click()
    await page.getByTestId('mixing-stage-source-remove').click()
    await expect(keysItem).toHaveCount(0)
    await expect(row).not.toContainText('Two things are wired')
    await page.getByTestId('mixing-stage-undo').click()
    await expect(keysItem).toHaveText(`${keys.name} (DI)`)
  })

  test('the description shares its line with the add buttons', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.setViewportSize({ width: 1440, height: 900 })
    for (const [section, button] of [
      ['stage', 'mixing-stage-add-mic'],
      ['people', 'mixing-people-add'],
      ['equipment', 'mixing-equipment-add'],
    ] as const) {
      await page.goto(`/mixing?view=settings&section=${section}`)
      const header = page
        .getByTestId(`mixing-setup-${section}`)
        .getByTestId('page-header')
      const description = header.locator('p')
      await expect(header.getByTestId(button)).toBeVisible()
      const text = await description.innerText()
      await expect(description).toHaveAttribute('data-tooltip', text)
      const line = await description.boundingBox()
      const add = await header.getByTestId(button).boundingBox()
      if (!line || !add) throw new Error(`${section}: nothing drawn`)
      // One line, beside the buttons.
      expect(line.height, section).toBeLessThanOrEqual(24)
      expect(
        Math.abs(line.y + line.height / 2 - (add.y + add.height / 2)),
        section,
      ).toBeLessThanOrEqual(4)
      expect(line.x + line.width, section).toBeLessThanOrEqual(add.x)
    }
    // A section with no add buttons keeps its description whole.
    await page.goto('/mixing?view=settings&section=devices')
    await expect(
      page
        .getByTestId('mixing-setup-devices')
        .getByTestId('page-header')
        .locator('p'),
    ).not.toHaveAttribute('data-tooltip', /./)
  })

  test('on a phone the description sits above the buttons and every item opens', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    const { keys } = await sharedChannel(request, created)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=settings&section=stage')
    const header = page
      .getByTestId('mixing-setup-stage')
      .getByTestId('page-header')
    const line = await header.locator('p').boundingBox()
    const add = await page.getByTestId('mixing-stage-add-mic').boundingBox()
    if (!line || !add) throw new Error('nothing drawn')
    expect(add.y).toBeGreaterThanOrEqual(line.y + line.height)
    expect(add.height).toBeGreaterThanOrEqual(44)

    const row = page.getByTestId('mixing-stage-row-ch-7')
    await expect(row).toContainText('48V')
    const rowBox = await row.boundingBox()
    expect((rowBox?.x ?? 0) + (rowBox?.width ?? 0)).toBeLessThanOrEqual(390)
    const keysItem = row.getByTestId(`mixing-stage-item-source-${keys.id}`)
    expect((await keysItem.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await keysItem.click()
    // The editor takes the list's place.
    await expect(page.getByTestId('mixing-stage-source-name')).toHaveValue(
      keys.name,
    )
    await expect(row).toBeHidden()
    await page.getByTestId('mixing-stage-source-cancel').click()
    await expect(row).toBeVisible()
  })

  test('in Romanian the stage shows no English', async ({ page, request }) => {
    await setAppLanguage(page, 'ro')
    await sharedChannel(request, created)
    await page.goto('/mixing?view=settings&section=stage')
    const section = page.getByTestId('mixing-setup-stage')
    await expect(section).toContainText('Adaugă microfon')
    await expect(section).toContainText('Două lucruri sunt legate')
    expect(await englishWordsIn(section)).toEqual([])
    await page.getByTestId('mixing-stage-add-mic').click()
    await expect(page.getByTestId('mixing-stage-mic-editor')).toBeVisible()
    expect(await englishWordsIn(section)).toEqual([])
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
