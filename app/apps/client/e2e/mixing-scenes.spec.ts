import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The Mixer tab edits one mix at a time against the demo mixer: the default
 * mix, a scene's or a song's. An edit in a scene is saved at once as an
 * override, marked on its strip and listed under "N changes", each with
 * Revert; the default mix stays as it was. (Settings beyond the fader, and
 * the confirmed setup writes kept out of every mix, are in
 * mixing-settings.api.spec.ts and mixing-setting-access.api.spec.ts.)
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
})
