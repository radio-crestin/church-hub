import { copyFileSync } from 'node:fs'
import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  type AiMixingChurch,
  aiMixingChurch,
  type MixConfig,
} from './helpers/ai-mixing-church'
import { setAppLanguage } from './helpers/app-language'

const OUT =
  '/home/sf/projects/church-hub/.superfactory/worktrees/T-381/.demo/T-381'
const DESK = '/mixing?view=stream&place=broadcast'
const OBS = '/settings/livestream/obs'
test.describe.configure({ mode: 'serial' })
test.setTimeout(240_000)

let church: AiMixingChurch
test.beforeAll(async () => {
  church = await aiMixingChurch()
  await church.start()
  const now = await church.config()
  await church.tool<{ config: MixConfig }>('broadcast_apply', {
    label: 'Own setup',
    config: {
      ...now,
      channels: [{ name: 'Mine', source: 1, follow: 'alwaysOn' }],
    },
  })
  await church.connectObs()
  await church.connectConsole()
  await expect
    .poll(async () => (await church.sound()).broughtOver, { timeout: 20_000 })
    .not.toBeNull()
  await church.connectPractice()
})
test.afterAll(() => church.close())

async function film(
  browser: Browser,
  id: string,
  path: string,
  act: (page: Page) => Promise<void>,
  theme: 'light' | 'dark' = 'dark',
) {
  const context = await browser.newContext({
    baseURL: church.server.baseURL,
    storageState: await church.request.storageState(),
    viewport: { width: 1920, height: 1080 },
    colorScheme: theme,
    recordVideo: { dir: `${OUT}/raw`, size: { width: 1920, height: 1080 } },
  })
  await context.addInitScript(
    (t) => localStorage.setItem('church-hub-theme', t),
    theme,
  )
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.goto(path)
  await page.addStyleTag({ content: 'html{zoom:1.35}' })
  await act(page)
  await page.waitForTimeout(1500)
  await context.close()
  copyFileSync(await page.video()!.path(), `${OUT}/rec/${id}.webm`)
}

const section = (page: Page) => page.getByTestId('obs-settings-sound')
const pick = (page: Page, name: RegExp) =>
  section(page).getByRole('radio', { name })

test('desk', async ({ browser }) => {
  await film(browser, 'desk', DESK, async (page) => {
    await expect(page.getByTestId('broadcast-strip-0')).toContainText('Pastor')
    await page.waitForTimeout(1500)
    await page.getByTestId('broadcast-strip-0-select').click()
    await page.waitForTimeout(3000)
  })
})
test('settings', async ({ browser }) => {
  await film(browser, 'settings', OBS, async (page) => {
    await section(page).scrollIntoViewIfNeeded()
    await expect(pick(page, /^AI Mixing/)).toBeChecked()
    await page.waitForTimeout(2500)
    await section(page).getByText("What wasn't copied").click()
    await page.getByTestId('obs-sound-open-mix').scrollIntoViewIfNeeded()
    await page.waitForTimeout(4000)
  })
})
test('switch', async ({ browser }) => {
  await film(browser, 'switch', OBS, async (page) => {
    await section(page).scrollIntoViewIfNeeded()
    await page.waitForTimeout(1200)
    await pick(page, /^Church Hub/).click()
    await church.playMix()
    await expect(pick(page, /^Church Hub/)).toBeChecked()
    await page.waitForTimeout(2500)
  })
})
test('live', async ({ browser }) => {
  church.obs.setStreaming(true)
  await film(browser, 'live', OBS, async (page) => {
    await section(page).scrollIntoViewIfNeeded()
    await expect(page.getByTestId('obs-sound-blocked')).toBeVisible()
    await page.waitForTimeout(3500)
  })
  church.obs.setStreaming(false)
})
test('back', async ({ browser }) => {
  await film(browser, 'back', OBS, async (page) => {
    await section(page).scrollIntoViewIfNeeded()
    await page.waitForTimeout(1200)
    await pick(page, /^AI Mixing/).click()
    await expect(pick(page, /^AI Mixing/)).toBeChecked()
    await page.waitForTimeout(2500)
  })
  await church.stopReaders()
})
test('undo', async ({ browser }) => {
  const res = await church.request.get('/api/mixing/changes?limit=50')
  const { changes } = (await res.json()).data as {
    changes: { groupId: string; reason: string }[]
  }
  const copied = changes.find((c) => c.reason === 'import:ai-mixing')!
  console.log('copied group', copied.groupId)
  await film(browser, 'undo', '/mixing', async (page) => {
    await page.waitForTimeout(1000)
    for (let n = 0; n < 8; n++) {
      const name = await page
        .getByTestId('mixing-undo')
        .getAttribute('aria-label')
      console.log(name)
      await page.getByTestId('mixing-undo').hover()
      await page.waitForTimeout(700)
      await page.getByTestId('mixing-undo').click()
      await page.waitForTimeout(900)
      if ((await church.config()).channels[0]?.name === 'Mine') break
    }
    await page.goto(DESK)
    await page.addStyleTag({ content: 'html{zoom:1.35}' })
    await expect(page.getByTestId('broadcast-strip-0')).toContainText('Mine')
    await page.waitForTimeout(2500)
  })
})
for (const [theme, lang, width] of [
  ['light', 'en', 1280],
  ['dark', 'ro', 390],
  ['light', 'ro', 390],
] as const) {
  test(`shot ${theme} ${lang} ${width}`, async ({ browser }) => {
    const context = await browser.newContext({
      baseURL: church.server.baseURL,
      storageState: await church.request.storageState(),
      viewport: { width, height: width === 390 ? 844 : 800 },
      colorScheme: theme,
      hasTouch: width === 390,
    })
    await context.addInitScript(
      (t) => localStorage.setItem('church-hub-theme', t),
      theme,
    )
    const page = await context.newPage()
    await setAppLanguage(page, lang)
    await page.goto(OBS)
    await section(page).locator('summary').click()
    await section(page).screenshot({
      path: `${OUT}/shot-${theme}-${lang}-${width}.png`,
    })
    await context.close()
  })
}
