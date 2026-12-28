import {
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import {
  AI_MIXING,
  type AiMixingChurch,
  aiMixingChurch,
  MIX,
  type MixConfig,
} from './helpers/ai-mixing-church'
import { setAppLanguage } from './helpers/app-language'

/**
 * Settings › Livestream › OBS › Sound in OBS (CH-381, CH-382, CH-423): one choice says where OBS gets its sound:
 * Church Hub's virtual mixer, or straight from the mixer. An OBS that plays AI Mixing has a sound of its own, kept
 * until someone chooses, and nothing on the page names AI Mixing. The virtual mixer is heard on this device first. The
 * first change says what it does in OBS and is agreed to; one that can't be made says why and changes nothing; one
 * chosen during a service waits; OBS can be put back. On the virtual mixer's page: AI Mixing's setup offered while it
 * is empty, then what wasn't copied. On a phone its choices take a finger and nothing runs off its side.
 */

test.describe.configure({ mode: 'serial' })

const OBS_SETTINGS = '/settings/livestream/obs'
const VIRTUAL_MIXER = '/mixing?view=mixer&mixer=virtual'

test.describe('Settings: whose sound OBS plays', () => {
  let church: AiMixingChurch
  /** The virtual mixer as a new install has it: no channels. */
  let empty: MixConfig

  test.beforeAll(async () => {
    church = await aiMixingChurch()
    await church.start()
    empty = await church.config()
    await church.connectObs()
    await church.connectConsole()
    await expect
      .poll(async () => (await church.copy()).copied, {
        timeout: 15_000,
      })
      .not.toBeNull()
    await church.connectPractice()
  })

  test.afterAll(() => church.close())

  /** A page as the church's admin opens it. */
  async function openPage(
    browser: Browser,
    lang: 'en' | 'ro',
    path: string,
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
    await page.goto(path)
    return page
  }

  /** The OBS settings, once they are read. */
  async function open(
    browser: Browser,
    lang: 'en' | 'ro',
    viewport?: { width: number; height: number },
  ): Promise<Page> {
    const page = await openPage(browser, lang, OBS_SETTINGS, viewport)
    // The app has started, and the server said what OBS plays.
    await page
      .getByTestId('obs-settings-sound')
      .getByRole('radio')
      .first()
      .waitFor()
    return page
  }

  const virtualMixer = (section: Locator) =>
    section.getByRole('radio', {
      name: /^(Church Hub’s virtual mixer|Mixerul virtual Church Hub)/,
    })
  /** None is chosen: OBS plays its own sound, and the page names no other program. */
  async function expectOwnSound(section: Locator, said: string) {
    await expect(section.getByTestId('obs-sound-own')).toHaveText(said)
    await expect(section.getByRole('radio')).toHaveCount(2)
    await expect(section.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(section).not.toContainText('AI Mixing')
  }
  /** What Church Hub changed in OBS since its `before`th request. */
  const changesIn = (before: number) =>
    church.obs
      .requests()
      .slice(before)
      .filter((r) => /^(Set|Create|Remove)/.test(r))
  const OWN =
    'OBS plays its own sound now. It stays like this until you choose.'

  test('says on the virtual mixer’s page what the copy left out, and the way to OBS’s sound', async ({
    browser,
  }) => {
    const page = await openPage(browser, 'en', VIRTUAL_MIXER)
    const copied = page.getByTestId('ai-mixing-copied')
    // The app has started, and the server said what was copied.
    await copied.waitFor()
    await expect(copied).toContainText(
      "AI Mixing's virtual mixer was copied into Church Hub on",
    )
    await copied.getByText("What wasn't copied or works differently").click()
    await expect(copied.getByTestId('ai-mixing-copied-left')).toContainText(
      'An installed VST3 plug-in on Pastor',
    )
    await copied
      .getByRole('link', { name: 'Hear it and choose the sound in OBS' })
      .click()
    await expect(page.getByTestId('obs-settings-sound')).toBeVisible()
    await page.context().close()
  })

  test('hears the virtual mixer on this device, OBS left alone and the mix off again after', async ({
    browser,
  }) => {
    const page = await open(browser, 'en')
    const section = page.getByTestId('obs-settings-sound')
    await expectOwnSound(section, OWN)
    await expect(section.getByTestId('obs-sound-open-mix')).toHaveAttribute(
      'href',
      '/mixing?mixer=virtual',
    )
    const before = church.obs.requests().length
    await section.getByRole('button', { name: 'Listen' }).click()
    await expect(section.getByTestId('monitor-now-label')).toHaveText(
      "Church Hub's virtual mixer",
      { timeout: 20_000 },
    )
    // Its packets are decoded and played.
    await expect(section.getByTestId('monitor-stats')).toContainText(
      /Delay \d+ ms/,
      { timeout: 10_000 },
    )
    expect(await church.tool('broadcast_status')).toMatchObject({
      running: true,
    })
    expect((await church.config()).output.target).toBe('none')
    await section.getByTestId('monitor-stop').click()
    await expect
      .poll(() => church.tool('broadcast_status'))
      .toMatchObject({ enabled: false, running: false })
    expect(changesIn(before)).toEqual([])
    await expectOwnSound(section, OWN)
    await page.context().close()
  })

  test('switches to Church Hub’s virtual mixer, and OBS is put back', async ({
    browser,
  }) => {
    const page = await open(browser, 'en')
    const section = page.getByTestId('obs-settings-sound')
    const churchHub = virtualMixer(section)
    await expectOwnSound(section, OWN)

    // The first change in this OBS: what it does there, agreed to first.
    await churchHub.click()
    const confirm = page.getByTestId('obs-sound-confirm')
    await expect(confirm).toContainText(
      'The sound OBS plays now is hidden, so only one is heard.',
    )
    await expect(confirm).not.toContainText('AI Mixing')
    await confirm.getByRole('button', { name: 'Leave it as it is' }).click()
    await expect(confirm).toBeHidden()
    await expectOwnSound(section, OWN)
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
    await expect.poll(() => church.obs.shownIn(AI_MIXING)).toEqual([])
    await expect(section.getByTestId('obs-sound-own')).toHaveCount(0)
    await expect(section.getByTestId('obs-sound-listen')).toHaveCount(0)

    // Switched off, the mix still leads to OBS: it isn't started only to be heard.
    await church.tool('broadcast_enable', { enabled: false })
    await expectOwnSound(section, OWN)
    const before = church.obs.requests().length
    await section.getByRole('button', { name: 'Listen' }).click()
    await expect(section.getByTestId('obs-sound-listen-error')).toContainText(
      'its sound goes straight to OBS or the stream',
    )
    expect(await church.tool('broadcast_status')).toMatchObject({
      enabled: false,
    })
    expect(changesIn(before)).toEqual([])
    await expectOwnSound(section, OWN)

    await section.getByTestId('obs-sound-put-back').click()
    await page
      .getByTestId('obs-sound-put-back-confirm')
      .getByRole('button', { name: 'Put OBS back' })
      .click()
    await expect(section.getByTestId('obs-sound-put-back')).toHaveCount(0)
    await expectOwnSound(section, OWN)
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
    const churchHub = virtualMixer(section)
    const own = 'Acum OBS are sunetul lui. Rămâne așa până alegi tu.'
    await expectOwnSound(section, own)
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
      'Sunetul mixerului virtual Church Hub nu a ajuns în OBS',
      { timeout: 25_000 },
    )
    await expectOwnSound(section, own)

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
    await expect(waiting).toContainText(
      'Sunetul trece pe „Mixerul virtual Church Hub”',
    )
    await waiting.getByTestId('obs-sound-keep').click()
    await expect(waiting).toBeHidden()
    await expectOwnSound(section, own)
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
    church.obs.setStreaming(false)
    await page.context().close()
  })

  test('an empty virtual mixer can’t be chosen: AI Mixing’s setup is offered on its page', async ({
    browser,
  }) => {
    // Emptied, then the setup asked for again, by hand.
    await church.tool('broadcast_apply', { label: 'Empty', config: empty })
    const page = await open(browser, 'ro')
    const section = page.getByTestId('obs-settings-sound')
    await expect(virtualMixer(section)).toBeDisabled()
    await expect(section.getByTestId('obs-sound-listen')).toHaveCount(0)
    await expect(section.getByTestId('obs-sound-problem')).toContainText(
      'Mixerul virtual Church Hub nu are încă niciun canal',
    )
    await section
      .getByRole('link', { name: 'Deschide mixerul virtual' })
      .click()
    const offer = page.getByTestId('ai-mixing-offer')
    await expect(offer.getByTestId('ai-mixing-offer-why')).toHaveText(
      'E ales mixerul de exersare. Alege mixerul vostru, apoi încearcă din nou.',
    )
    const copy = offer.getByRole('button', { name: 'Copiază setările' })
    await expect(copy).toBeDisabled()

    await church.reconnect(await church.hall())
    await expect(offer.getByTestId('ai-mixing-offer-why')).toHaveCount(0)
    await copy.click()
    await expect(page.getByTestId('ai-mixing-copied')).toBeVisible()
    await expect(offer).toHaveCount(0)
    expect((await church.config()).channels.map(({ name }) => name)).toContain(
      'Pastor',
    )
    expect(church.obs.shownIn(AI_MIXING)).toEqual(['Live', 'Sound'])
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
