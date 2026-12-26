import { type Browser, expect, type Page, test } from '@playwright/test'

import {
  AI_MIXING,
  type AiMixingChurch,
  aiMixingChurch,
  MIX,
} from './helpers/ai-mixing-church'
import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Livestream › OBS › Sound in OBS (CH-381, CH-382): one choice says where OBS gets its sound: Church Hub,
 * straight from the mixer, or AI Mixing where it is in use. The first change says what it does in OBS and is agreed
 * to; choosing Church Hub shows it is being switched and then chosen; a switch that can't be made says why and keeps
 * the choice; one chosen during a service waits; OBS can be put back. Beside it, that AI Mixing's setup was copied
 * and what of it wasn't, in the person's language. On a phone its choices take a finger and nothing runs off its side.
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
    // The app has started, and the server said what OBS plays.
    await page
      .getByTestId('obs-settings-sound')
      .getByRole('radio')
      .first()
      .waitFor()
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

    // The first change in this OBS: what it does there, agreed to first.
    await churchHub.click()
    const confirm = page.getByTestId('obs-sound-confirm')
    await expect(confirm).toContainText('AI Mixing’s source is hidden.')
    await confirm.getByRole('button', { name: 'Leave it as it is' }).click()
    await expect(confirm).toBeHidden()
    await expect(aiMixing).toBeChecked()
    expect(church.obs.shownIn(MIX)).toEqual([])
    await churchHub.click()
    await confirm.getByRole('button', { name: 'Change the sound' }).click()
    await expect(churchHub).toHaveAttribute('aria-busy', 'true')
    await church.playMix()
    // Not switching any more: OBS plays the mix, or the page would say why it doesn't.
    await churchHub
      .and(page.locator('[aria-busy=true]'))
      .waitFor({ state: 'detached' })
    await expect(churchHub).toBeChecked()
    await expect(aiMixing).not.toBeChecked()
    await expect.poll(() => church.obs.shownIn(AI_MIXING)).toEqual([])

    await aiMixing.click()
    await expect(aiMixing).toBeChecked()
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    await expect.poll(() => church.obs.shownIn(MIX)).toEqual([])
    await church.stopReaders()

    await section.getByTestId('obs-sound-put-back').click()
    await page
      .getByTestId('obs-sound-put-back-confirm')
      .getByRole('button', { name: 'Put OBS back' })
      .click()
    await expect(section.getByTestId('obs-sound-put-back')).toHaveCount(0)
    await expect(aiMixing).toBeChecked()
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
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
    await page
      .getByTestId('obs-sound-confirm')
      .getByRole('button', { name: 'Schimbă sunetul' })
      .click()
    // Nothing reads the mix: OBS gets its 15 seconds.
    await expect(section.getByRole('alert')).toContainText(
      'Mixajul din Church Hub nu a ajuns în OBS',
      { timeout: 25_000 },
    )
    await expect(
      section.getByRole('radio', { name: /^AI Mixing/ }),
    ).toBeChecked()

    church.obs.setStreaming(true)
    await expect(section.getByTestId('obs-sound-hint')).toHaveText(
      'Slujba e în direct. Schimbarea aleasă acum se face după ce se termină.',
    )
    await churchHub.click()
    await page
      .getByTestId('obs-sound-confirm')
      .getByRole('button', { name: 'Schimbă sunetul' })
      .click()
    const waiting = section.getByTestId('obs-sound-waiting')
    await expect(waiting).toContainText('Sunetul trece pe „Church Hub”')
    await waiting.getByTestId('obs-sound-keep').click()
    await expect(waiting).toBeHidden()
    church.obs.setStreaming(false)
    await page.context().close()
  })

  test('a computer without AI Mixing: Church Hub is chosen before OBS is connected', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto(OBS_SETTINGS)
    const section = page.getByTestId('obs-settings-sound')
    await section.getByRole('radio').first().waitFor()
    await expect(section.getByRole('radio')).toHaveCount(2)
    await expect(section.getByTestId('obs-sound-church-hub')).toBeChecked()
    await expect(section.getByTestId('obs-sound-hint')).toHaveText(
      'Connect OBS above, and Church Hub sets its sound up.',
    )
  })
})
