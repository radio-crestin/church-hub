import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openSelect, selectOption } from './helpers/select-option'

/**
 * The Mixer tab edits one mix at a time against the demo mixer: the default
 * mix, a scene's or a song's. The selector opens on the scene on air and
 * says where an edit goes; an edit in a scene is saved at once as an
 * override, marked on its strip and listed under "N changes", each with
 * Revert; the default mix stays as it was; settings beyond the fader and
 * mute reach the console; routing, preamp gain and 48 V go to the console
 * at once, confirmed, and stay out of every mix.
 */

type Request = APIRequestContext

const STAMP = Date.now()
const SERMON = `E2E Predica ${STAMP}`
const BREAK = `E2E Pauza ${STAMP}`
/** Tobe, a channel the demo names. */
const DRUMS = 'ch/13'
const drums = { kind: 'channel', number: 13 }
const DEFAULT_VALUES = [
  { target: drums, param: 'on', value: true },
  { target: drums, param: 'level', value: -10 },
]

const sceneIds: number[] = []

interface Layer {
  scope: string
  key: string
  values: { target: unknown; param: string; value: unknown }[]
}

async function layers(request: Request): Promise<Layer[]> {
  const res = await request.get('/api/mixing/mixes')
  expect(res.status()).toBe(200)
  return (await res.json()).data
}

const sceneValues = async (request: Request) =>
  (await layers(request)).find(
    (layer) => layer.scope === 'scene' && layer.key === SERMON,
  )?.values ?? []

const defaultValues = async (request: Request) =>
  (await layers(request)).find((layer) => layer.scope === 'default')?.values

async function clearMixes(request: Request) {
  for (const { scope, key } of await layers(request)) {
    const path =
      scope === 'default' ? 'default' : `${scope}/${encodeURIComponent(key)}`
    await request.delete(`/api/mixing/mixes/${path}`)
  }
}

async function switchScene(request: Request, sceneName: string) {
  const res = await request.post(
    `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`,
  )
  expect(res.ok()).toBe(true)
}

async function consoleSetting(request: Request, prefix: string, param: string) {
  const res = await request.get(`/api/mixing/settings?prefix=${prefix}`)
  const list = (await res.json()).data as { param: string; value: unknown }[]
  return list.find((setting) => setting.param === param)?.value
}

const openMixer = (page: Page, layer?: string) =>
  page.goto(
    `/mixing?tab=mixer${layer ? `&layer=${encodeURIComponent(layer)}` : ''}`,
  )

test.describe.configure({ mode: 'serial' })

test.describe('Mixing: the Mixer edits one mix', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await res.json()).data.state).toBe('connected')
    for (const sceneName of [SERMON, BREAK]) {
      const scene = await request.post('/api/livestream/obs/scenes', {
        data: { sceneName },
      })
      expect(scene.status()).toBe(201)
      sceneIds.push((await scene.json()).data.id)
    }
  })

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    await clearMixes(request)
    await request.put('/api/mixing/mixes/default', {
      data: { values: DEFAULT_VALUES },
    })
    await request.put('/api/mixing/following', { data: { following: true } })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await clearMixes(request)
    for (const id of sceneIds) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    await request.put('/api/mixing/following', { data: { following: true } })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('the selector opens on the scene on air, never follows by itself, and says where changes go', async ({
    page,
    request,
  }) => {
    await switchScene(request, SERMON)
    await openMixer(page)
    const selector = page.getByTestId('mixing-scene-selector')
    const context = page.getByTestId('mixing-scene-context')
    await expect(selector).toHaveAttribute('data-value', `scene:${SERMON}`)
    await expect(selector.getByRole('img', { name: 'On air' })).toBeVisible()
    await expect(context).toHaveAttribute('data-context', 'onAir')
    await expect(context).toContainText('Changes affect the console now.')
    await expect(page.getByTestId('mixing-console-name')).toHaveText(
      'Demo mixer (X32)',
    )

    // Default mix, the scenes (the one on air ringed) and the songs.
    const list = await openSelect(selector)
    const option = (param: string) =>
      list.locator(`[role="option"][data-value="${param}"]`)
    await expect(list.getByRole('group', { name: 'Scenes' })).toContainText(
      SERMON,
    )
    await expect(
      option(`scene:${SERMON}`).getByRole('img', { name: 'On air' }),
    ).toBeVisible()
    await expect(
      option(`scene:${BREAK}`).getByRole('img', { name: 'On air' }),
    ).toHaveCount(0)
    await expect(
      list.getByRole('group', { name: 'Songs' }).getByRole('option').last(),
    ).toHaveText('Choose a song…')
    await option('default').click()
    await expect(page).toHaveURL(/layer=default/)
    await expect(context).toHaveAttribute('data-context', 'default')
    await expect(context).toContainText(
      'Changes apply wherever no scene or song overrides them.',
    )

    // Another scene going on air leaves the choice where it is.
    await switchScene(request, BREAK)
    await expect(
      page.getByTestId('mixing-scene-selector').getByRole('img'),
    ).toHaveCount(0)
    await expect(selector).toHaveAttribute('data-value', 'default')

    await selectOption(selector, `scene:${SERMON}`)
    await expect(context).toHaveAttribute('data-context', 'sceneLater')
    await expect(context).toContainText(`Saved for when ${SERMON} is on air.`)

    // Pausing the following says so, and resuming goes back.
    await page.getByTestId('mixing-follow-toggle').click()
    await expect(context).toHaveAttribute('data-context', 'paused')
    await expect(context).toContainText('Following is paused.')
    await page.getByTestId('mixing-follow-toggle').click()
    await expect(context).toHaveAttribute('data-context', 'sceneLater')
  })

  test('an edit in a scene becomes a marked override, reverts, and leaves the default mix alone', async ({
    page,
    request,
  }) => {
    await switchScene(request, BREAK)
    await openMixer(page, `scene:${SERMON}`)
    const count = page.getByTestId('mixing-changes-count')
    const strip = page.getByTestId(`mixing-strip-${DRUMS}`)
    const level = page.getByTestId(`mixing-strip-${DRUMS}-level`)
    await expect(count).toHaveText('0 changes')
    // The default mix's fader, inherited.
    await expect(level).toHaveText('-10.0 dB')
    await expect(
      page.getByTestId(`mixing-strip-${DRUMS}-level-changed`),
    ).toHaveCount(0)

    await page.getByTestId(`mixing-strip-${DRUMS}-mute`).click()
    await expect(
      page.getByTestId(`mixing-strip-${DRUMS}-mute-changed`),
    ).toBeVisible()
    await expect(strip).toContainText('1 changed')
    await expect(count).toHaveText('1 change')
    await expect
      .poll(() => sceneValues(request))
      .toEqual([{ target: drums, param: 'on', value: false }])

    // Down a dB is an override; back up to the default's drops it.
    const fader = page.getByTestId(`mixing-strip-${DRUMS}-fader`)
    await fader.focus()
    await page.keyboard.press('ArrowDown')
    await expect(level).toHaveText('-11.0 dB')
    await expect(
      page.getByTestId(`mixing-strip-${DRUMS}-level-changed`),
    ).toBeVisible()
    await expect(count).toHaveText('2 changes')
    await page.keyboard.press('ArrowUp')
    await expect(count).toHaveText('1 change')
    await expect
      .poll(() => sceneValues(request))
      .toEqual([{ target: drums, param: 'on', value: false }])

    // The inspector shows the default's value and reverts one setting.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(count).toHaveText('2 changes')
    await page.getByTestId(`mixing-strip-${DRUMS}-open`).click()
    const inspector = page.getByTestId('mixing-inspector')
    await expect(inspector).toContainText(SERMON)
    const fadeRow = inspector
      .locator('li[data-source="layer"]')
      .filter({ hasText: 'Default: -10.0 dB' })
    await expect(fadeRow).toHaveCount(1)
    await fadeRow.getByRole('button', { name: /^Revert/ }).click()
    await expect(level).toHaveText('-10.0 dB')
    await expect(count).toHaveText('1 change')

    // Revert channel drops what the scene sets on it.
    await page.getByTestId('mixing-inspector-revert-strip').click()
    await expect(count).toHaveText('0 changes')
    await expect.poll(() => sceneValues(request)).toEqual([])
    await page.getByTestId('mixing-inspector-close').click()

    // "N changes" lists them, each with Revert, and Revert all asks first.
    await page.getByTestId(`mixing-strip-${DRUMS}-mute`).click()
    await fader.focus()
    await page.keyboard.press('ArrowDown')
    await expect(count).toHaveText('2 changes')
    await count.click()
    const changes = page.getByTestId('mixing-changes-list')
    await expect(changes.locator('li')).toHaveCount(2)
    await expect(
      page.getByTestId('mixing-change-row-channel:13:level'),
    ).toContainText('Default: -10.0 dB')
    await page.getByTestId('mixing-change-row-channel:13:level-revert').click()
    await expect(changes.locator('li')).toHaveCount(1)
    await page.getByTestId('mixing-revert-all').click()
    const confirm = page.getByTestId('mixing-revert-all-confirm')
    await expect(confirm).toContainText(
      '1 change goes back to the default mix.',
    )
    await confirm.getByRole('button', { name: 'Revert all' }).click()
    await expect(count).toHaveText('0 changes')
    await expect(changes).toContainText(
      'No changes: this uses the default mix.',
    )
    await expect.poll(() => sceneValues(request)).toEqual([])

    // The default mix kept its own values all along.
    expect(await defaultValues(request)).toEqual(DEFAULT_VALUES)
  })

  test('settings beyond the fader reach the demo mixer, and 48 V asks first and stays out of the mix', async ({
    page,
    request,
  }) => {
    await switchScene(request, SERMON)
    await openMixer(page)
    await expect(page.getByTestId('mixing-scene-selector')).toHaveAttribute(
      'data-value',
      `scene:${SERMON}`,
    )
    const eqWas = await consoleSetting(request, 'ch/13', 'eq/on')
    const phantomWas = await consoleSetting(
      request,
      'headamp/000',
      'headamp/000/phantom',
    )
    try {
      await page.getByTestId(`mixing-strip-${DRUMS}-open`).click()
      await page.getByTestId('mixing-section-eq-toggle').click()
      await page.getByTestId('mixing-setting-ch-13-eq-on-control').click()
      await expect
        .poll(() => consoleSetting(request, 'ch/13', 'eq/on'))
        .toBe(eqWas === 'ON' ? 'OFF' : 'ON')
      await page.getByTestId('mixing-setting-ch-13-eq-1-g-control').fill('4')
      await expect
        .poll(() => consoleSetting(request, 'ch/13', 'eq/1/g'))
        .toBeCloseTo(4, 0)
      await expect(
        page.getByTestId('mixing-setting-ch-13-eq-1-g-changed'),
      ).toBeVisible()
      await expect(page.getByTestId('mixing-section-eq')).toContainText(
        '2 changed',
      )
      await expect
        .poll(async () =>
          (await sceneValues(request)).map((value) => value.param).sort(),
        )
        .toEqual(['eq/1/g', 'eq/on'])
      await page.getByTestId('mixing-inspector-close').click()

      // 48 V: the console at once, after a confirmation, in no mix.
      await page.getByTestId('mixing-console-open').click()
      await page.getByTestId('mixing-section-preamps-toggle').click()
      await page
        .getByTestId('mixing-setting-headamp-000-phantom-control')
        .click()
      const confirm = page.getByTestId('mixing-confirm-write')
      await expect(confirm).toBeVisible()
      await confirm.getByRole('button', { name: 'Change' }).click()
      await expect
        .poll(() =>
          consoleSetting(request, 'headamp/000', 'headamp/000/phantom'),
        )
        .toBe(phantomWas === 'ON' ? 'OFF' : 'ON')
      expect(
        (await sceneValues(request)).map((value) => value.param).sort(),
      ).toEqual(['eq/1/g', 'eq/on'])
    } finally {
      await request.post('/api/mixing/apply', {
        data: {
          confirm: true,
          changes: [
            { target: drums, param: 'eq/on', value: eqWas },
            {
              target: { kind: 'console' },
              param: 'headamp/000/phantom',
              value: phantomWas,
            },
          ],
        },
      })
    }
  })
})
