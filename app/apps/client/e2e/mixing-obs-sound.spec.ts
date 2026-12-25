import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  AI_MIXING,
  type AiMixingChurch,
  aiMixingChurch,
  MIX,
} from './helpers/ai-mixing-church'
import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Livestream › OBS › Sound in OBS (CH-381): where AI Mixing is in use, one choice says whose sound OBS
 * plays; choosing Church Hub shows it is being switched and then chosen; a switch that can't be made says why and
 * keeps the choice; beside it, that AI Mixing's setup was copied and what of it wasn't, in the person's language. On
 * a phone its choices take a finger and nothing runs off its side.
 */

test.describe.configure({ mode: 'serial' })

const OBS_SETTINGS = '/settings/livestream/obs'

test.describe('Settings: whose sound OBS plays', () => {
  let church: AiMixingChurch

  test.beforeAll(async () => {
    church = await aiMixingChurch()
    await church.start()
    await church.connectObs()
    await church.connectConsole()
    await expect
      .poll(async () => (await church.sound()).broughtOver, {
        timeout: 15_000,
      })
      .not.toBeNull()
    await church.connectPractice()
  })

  test.afterAll(() => church.close())

  /** The settings page as the church's admin opens it. */
  async function open(
    browser: Browser,
    lang: 'en' | 'ro',
    viewport = { width: 1280, height: 800 },
  ): Promise<Page> {
    const context = await browser.newContext({
      baseURL: church.server.baseURL,
      storageState: await church.request.storageState(),
      viewport,
      hasTouch: viewport.width < 600,
    })
    const page = await context.newPage()
    await setAppLanguage(page, lang)
    await page.goto(OBS_SETTINGS)
    return page
  }

  test('switches to Church Hub and back, with what the copy left out beside it', async ({
    browser,
  }) => {
    const page = await open(browser, 'en')
    const section = page.getByTestId('obs-settings-sound')
    const aiMixing = section.getByRole('radio', { name: /^AI Mixing/ })
    const churchHub = section.getByRole('radio', { name: /^Church Hub/ })
    await expect(aiMixing).toBeChecked()
    await expect(section.getByTestId('ai-mixing-copy')).toContainText(
      "AI Mixing's virtual mixer was copied into Church Hub on",
    )
    await section.getByText("What wasn't copied or works differently").click()
    await expect(section.getByTestId('ai-mixing-copy-left')).toContainText(
      'An installed VST3 plug-in on Pastor',
    )

    await churchHub.click()
    await expect(churchHub).toHaveAttribute('aria-busy', 'true')
    await church.playMix()
    await expect(churchHub).toBeChecked()
    await expect(aiMixing).not.toBeChecked()
    await expect.poll(() => church.obs.shownIn(AI_MIXING)).toEqual([])

    await aiMixing.click()
    await expect(aiMixing).toBeChecked()
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    await church.stopReaders()
    await page.context().close()
  })

  test('says why it stays when Church Hub is not heard, and waits out a live service', async ({
    browser,
  }) => {
    // OBS's own 15 seconds are half of a test's usual time.
    test.slow()
    const page = await open(browser, 'ro', { width: 390, height: 844 })
    const section = page.getByTestId('obs-settings-sound')
    const churchHub = section.getByRole('radio', { name: /^Church Hub/ })
    expect((await churchHub.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    expect(
      await section.evaluate((el) => el.scrollWidth - el.clientWidth),
      'nothing runs off its side',
    ).toBeLessThanOrEqual(0)

    await churchHub.click()
    // Nothing reads the mix: OBS gets its 15 seconds.
    await expect(section.getByRole('alert')).toContainText(
      'Mixajul din Church Hub nu a ajuns în OBS',
      { timeout: 25_000 },
    )
    await expect(
      section.getByRole('radio', { name: /^AI Mixing/ }),
    ).toBeChecked()

    church.obs.setStreaming(true)
    await expect(section.getByTestId('obs-sound-blocked')).toHaveText(
      'O slujbă e în direct. Poți schimba după ce se termină.',
    )
    await expect(churchHub).toBeDisabled()
    church.obs.setStreaming(false)
    await expect(churchHub).toBeEnabled()
    await page.context().close()
  })

  test('a computer without AI Mixing has nothing to choose', async ({
    page,
  }) => {
    await page.goto(OBS_SETTINGS)
    await expect(page.getByTestId('obs-settings-camera-sync')).toBeVisible()
    await expect(page.getByTestId('obs-settings-sound')).toHaveCount(0)
  })
})
