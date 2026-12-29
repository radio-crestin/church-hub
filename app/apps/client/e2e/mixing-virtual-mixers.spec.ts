import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { openActionsMenu, selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { expectBarsWhole } from './helpers/control-bar'
import { ExtraServer } from './helpers/extra-server'
import { runTool } from './helpers/mixing-tool'
import { plugSoundCards, type TestSoundCard } from './helpers/sound-cards'
import { TEST_SOUND_CARDS_FILE } from '../playwright.config'

/**
 * Making a virtual mixer in the app (CH-421), on a computer with no console:
 * the button on the empty Mixing page, the sounds chosen by their moving
 * bars, and the new mixer's desk, playing. On the desk an input is added, a
 * channel renamed, its input changed and the channel removed; a card that
 * is unplugged is named; the mixer itself is renamed, removed after a question, and brought back with Undo.
 * What it sounds like: mixing-virtual-mixers.api.
 */

test.describe.configure({ mode: 'serial' })

const MICROPHONE: TestSoundCard = {
  id: 'mic',
  name: 'USB microphone',
  inputs: 1,
  rate: 48_000,
  hz: 440,
  db: -12,
}
const LINE_IN: TestSoundCard = {
  id: 'line',
  name: 'Line in',
  inputs: 2,
  rate: 44_100,
  hz: 300,
  db: -18,
}

const KEYBOARD: TestSoundCard = {
  id: 'keys',
  name: 'Keyboard',
  inputs: 2,
  rate: 48_000,
  hz: 600,
  db: -18,
}

const RACK: TestSoundCard = {
  id: 'rack',
  name: 'Behringer U-PHORIA UMC1820 USB Audio Interface (2- High Definition)',
  inputs: 18,
  rate: 48_000,
  hz: 500,
  db: -18,
}

interface Mixer {
  kind: string
  id: string
  name: string
}

const mixers = async (request: APIRequestContext) =>
  (await (await request.get('/api/mixing/mixers')).json()).data as Mixer[]

const others = async (request: APIRequestContext) =>
  (await mixers(request)).filter(
    ({ kind, id }) => kind === 'virtual' && id !== 'virtual',
  )

async function openNewMixer(page: Page) {
  await page.goto('/mixing?view=mixer')
  await expect(page.getByTestId('mixing-no-console')).toBeVisible()
  // The one every church has from the start.
  await expect(page.getByTestId('mixing-no-console-virtual')).toContainText(
    'Virtual mixer',
  )
  await page.getByTestId('new-virtual-mixer-open').click()
  const window = page.getByTestId('new-virtual-mixer')
  await expect(window).toBeVisible()
  return window
}

/** How much of a level bar is lit, 0 to 1. */
const barLit = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((bar) => {
    const { width, height } = bar as HTMLCanvasElement
    const line = (bar as HTMLCanvasElement)
      .getContext('2d')
      ?.getImageData(0, Math.floor(height / 2), width, 1).data
    // The part not lit is the bar's own grey; a lit pixel has a colour.
    let lit = 0
    for (let x = 0; line && x < width; x++) {
      const [r, g, b] = line.slice(x * 4, x * 4 + 3)
      if (
        Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0) >
        40
      )
        lit++
    }
    return lit / width
  })

test.describe('Mixing: a virtual mixer made in the app', () => {
  test.beforeAll(async ({ request }) => {
    plugSoundCards([MICROPHONE, LINE_IN])
    expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
    await runTool(request, 'broadcast_enable', { enabled: false })
    await runTool(request, 'mixer_inputs', { refresh: true })
  })

  test.beforeEach(({ page }) => setAppLanguage(page, 'en'))

  test.afterAll(async ({ request }) => {
    await runTool(request, 'broadcast_enable', { enabled: false })
    for (const { id } of await others(request)) {
      await runTool(request, 'device_remove', { deviceId: id })
    }
    plugSoundCards([])
  })

  test('with no console, a mixer is made from a microphone and plays at once', async ({
    page,
    request,
    browser,
  }) => {
    const window = await openNewMixer(page)
    const microphone = window.getByTestId('virtual-input-test:mic')
    await expect(microphone).toContainText('USB microphone')
    // Its bar moves: that is how a person tells two apart.
    await expect
      .poll(() => barLit(page, 'mixing-meter-input:test:mic'))
      .toBeGreaterThan(0.5)
    await window.getByRole('checkbox', { name: 'USB microphone' }).check()
    await window.getByTestId('new-virtual-mixer-name').fill('Small hall')

    // A card plugged in now is found, and what is chosen and typed stays.
    plugSoundCards([MICROPHONE, LINE_IN, KEYBOARD])
    await window.getByTestId('virtual-inputs-look-again').click()
    await expect(window.getByTestId('virtual-input-test:keys')).toBeVisible()
    await expect(
      window.getByRole('checkbox', { name: 'USB microphone' }),
    ).toBeChecked()
    await expect(window.getByTestId('new-virtual-mixer-name')).toHaveValue(
      'Small hall',
    )
    expect(await others(request)).toEqual([])
    plugSoundCards([MICROPHONE, LINE_IN])

    await window.getByTestId('new-virtual-mixer-create').click()

    const desk = page.getByTestId('broadcast-view')
    await expect(desk).toContainText('Small hall')
    await expect(desk.getByTestId('broadcast-strip-0')).toContainText(
      'USB microphone',
    )
    await expect(desk.getByTestId('broadcast-stopped')).toBeHidden()
    await expect(
      page.getByTestId('mixer-bar').getByRole('switch', { name: 'Small hall' }),
    ).toBeChecked()

    // On a device that never opened it, Mixing shows the mixer that is on.
    const other = await browser.newContext()
    const there = await other.newPage()
    await there.goto('/mixing?view=mixer')
    await expect(there.getByTestId('broadcast-view')).toContainText(
      'Small hall',
    )
    await other.close()
  })

  test('on its desk an input is added; a channel is renamed, given another input, and removed', async ({
    page,
    request,
  }) => {
    const [mixer] = await others(request)
    await page.goto(`/mixing?view=mixer&mixer=${mixer?.id}`)
    const desk = page.getByTestId('broadcast-view')
    await page.getByTestId('virtual-add-inputs-open').click()
    const add = page.getByTestId('virtual-add-inputs')
    await expect(add.getByTestId('virtual-input-test:mic')).toContainText(
      'Already in this mixer',
    )
    await add.getByRole('checkbox', { name: 'Line in' }).check()
    await add.getByTestId('virtual-add-inputs-add').click()
    await expect(add).toBeHidden()
    await expect(desk.getByTestId('broadcast-strip-1')).toContainText(
      'Line in L',
    )
    // Its name may be cut off there: the number tells a card's inputs apart.
    await expect(desk.getByTestId('broadcast-strip-1')).toContainText('Input 1')
    await expect(desk.getByTestId('broadcast-strip-2')).toContainText(
      'Line in R',
    )

    await desk.getByTestId('broadcast-strip-1-select').click()
    await desk.getByTestId('broadcast-channel-settings').click()
    const name = page.getByTestId('broadcast-setting-name')
    await name.fill('Guitar')
    await name.press('Enter')
    await expect(desk.getByTestId('broadcast-strip-1')).toContainText('Guitar')
    await page
      .getByTestId('broadcast-setting-source')
      .selectOption({ label: 'Line in R' })
    await expect
      .poll(async () => {
        const { config } = await runTool<{
          config: { channels: { name: string; source: number }[] }
        }>(request, 'broadcast_get', { mixer: mixer?.id })
        return config.channels[1]
      })
      .toMatchObject({ name: 'Guitar', source: 2 })
    await page.getByTestId('broadcast-setting-remove').click()
    await expect(desk.getByTestId('broadcast-strip-2')).toHaveCount(0)
    await expect(desk.getByTestId('broadcast-strip-1')).toContainText(
      'Line in R',
    )
  })

  test('what is used live is right over its faders, what sets it up in More, and its faders are whole on a small laptop', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    const [mixer] = await others(request)
    await page.goto(`/mixing?view=mixer&mixer=${mixer?.id}`)
    const bar = page.getByTestId('mixer-bar')
    const desk = page.getByTestId('broadcast-view')
    for (const id of [
      'virtual-add-inputs-open',
      'broadcast-profile-menu',
      'broadcast-onair-leg-backup',
    ]) {
      await expect(bar.getByTestId(id), id).toBeVisible()
    }
    // It is a virtual mixer's: a console's tabs are not there.
    await expect(bar.getByTestId('mixing-strip-tabs')).toHaveCount(0)
    for (const [menu, item, window] of [
      ['mixing-actions-menu', 'broadcast-open-output', 'broadcast-output'],
      [
        'broadcast-profile-menu',
        'broadcast-open-profiles',
        'broadcast-profiles',
      ],
    ]) {
      await selectAction(page, menu, item)
      await expect(page.getByTestId(window)).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.getByTestId(window)).toHaveCount(0)
    }
    await expect(desk.getByTestId('broadcast-strip-0')).toBeInViewport({
      ratio: 1,
    })

    // Pressed twice at the same place, it is as it was, at any width.
    await page.setViewportSize({ width: 1440, height: 900 })
    const onOff = bar.getByRole('switch', { name: mixer?.name })
    await expect(onOff).toBeChecked()
    await expect(bar.getByTestId('broadcast-onair')).toBeVisible()
    const place = await onOff.boundingBox()
    await onOff.click()
    await expect(onOff).not.toBeChecked()
    await expect(page.getByTestId('broadcast-stopped')).toBeVisible()
    // Off, nothing is on air to choose.
    await expect(bar.getByTestId('broadcast-onair')).toBeHidden()
    expect(await onOff.boundingBox()).toEqual(place)
    await onOff.click()
    await expect(onOff).toBeChecked()
    await expect(bar.getByTestId('broadcast-onair')).toBeVisible()

    // On a tablet too each is whole and in reach, with the longer Romanian names.
    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(bar.getByTestId('broadcast-onair')).toBeVisible()
    for (const width of [768, 820, 1024, 1112, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 })
      await expectBarsWhole(page)
      // What the switch says is beside it, whatever comes after.
      await expect(bar.getByText('Pornit', { exact: true })).toBeVisible()
      // In the row or in More, never in both.
      const inRow = bar.getByTestId('virtual-add-inputs-open')
      await expect(inRow).toHaveCount(width < 1280 ? 0 : 1)
      const menu = await openActionsMenu(page, 'mixing-actions-menu')
      await expect(menu.getByTestId('virtual-add-inputs-open')).toHaveCount(
        width < 1280 ? 1 : 0,
      )
      await page.keyboard.press('Escape')
      await expect(menu).toBeHidden()
    }
  })

  test('as the page opens and while it starts, no microphone is said to be missing', async ({
    page,
    request,
  }) => {
    const [mixer] = await others(request)
    // Every sentence the desk shows in place of the sound, however short.
    await page.addInitScript(() => {
      const said = new Set<string>()
      Object.assign(window, { said })
      new MutationObserver(() => {
        const text = document.querySelector(
          '[data-testid="broadcast-stopped"]',
        )?.textContent
        if (text) said.add(text)
      }).observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
      })
    })
    const said = () =>
      page.evaluate(() => [
        ...(window as unknown as { said: Set<string> }).said,
      ])
    // Whether it plays is known last.
    const { promise: opened, resolve: opens } = Promise.withResolvers<void>()
    await page.route('**/tools/broadcast_status', async (route) => {
      await opened
      await route.continue()
    })
    await page.goto(`/mixing?view=mixer&mixer=${mixer?.id}`)
    const bar = page.getByTestId('mixer-bar')
    const onAir = bar.getByTestId('broadcast-onair')
    await expect(page.getByTestId('broadcast-strip-0')).toBeVisible()
    expect(await said()).toEqual([])
    opens()
    await expect(onAir).toBeVisible()
    expect(await said()).toEqual([])

    plugSoundCards([{ ...MICROPHONE, slow: true }, LINE_IN])
    const onOff = bar.getByRole('switch', { name: mixer?.name })
    await onOff.click()
    await expect(page.getByTestId('broadcast-stopped')).toHaveText(
      'Off: nothing is mixed here now.',
    )
    await onOff.click()
    await expect(onAir).toBeVisible()
    plugSoundCards([MICROPHONE, LINE_IN])
    expect(await said()).toEqual([
      'Off: nothing is mixed here now.',
      'Starting…',
    ])
  })

  test('a card whose cable is pulled is named with its silent channels, until it is back', async ({
    page,
    request,
  }) => {
    const [mixer] = await others(request)
    await page.goto(`/mixing?view=mixer&mixer=${mixer?.id}`)
    const desk = page.getByTestId('broadcast-view')
    const lost = desk.getByTestId('broadcast-lost-card')
    await expect(desk.getByTestId('broadcast-strip-1')).toBeVisible()
    await expect(lost).toHaveCount(0)

    plugSoundCards([MICROPHONE, { ...LINE_IN, unplugged: true }])
    await expect(lost).toHaveText(
      'No sound comes from Line in: Line in R is silent until it is back. If it is in another socket now, choose it again in the channel’s settings.',
      { timeout: 20_000 },
    )
    await expect(desk.getByTestId('broadcast-stopped')).toBeHidden()

    plugSoundCards([MICROPHONE, LINE_IN])
    await expect(lost).toHaveCount(0, { timeout: 20_000 })

    // Its first card, which the mix runs on: the others play on, and it joins them again.
    plugSoundCards([{ ...MICROPHONE, unplugged: true }, LINE_IN])
    await expect(lost).toContainText('No sound comes from USB microphone', {
      timeout: 20_000,
    })
    await expect(desk.getByTestId('broadcast-stopped')).toBeHidden()

    plugSoundCards([MICROPHONE, LINE_IN])
    await expect(lost).toHaveCount(0, { timeout: 20_000 })
  })

  test('a microphone put in another socket is said to be gone, and chosen again by name', async ({
    page,
    request,
  }) => {
    const [played] = await others(request)
    const { id } = await runTool<{ id: string }>(request, 'mixer_create', {
      name: 'Pulpit',
      inputs: [{ device: 'test:mic' }],
    })
    try {
      await runTool(request, 'broadcast_enable', { mixer: id, enabled: true })
      await page.goto(`/mixing?view=mixer&mixer=${id}`)
      const desk = page.getByTestId('broadcast-view')
      const stopped = desk.getByTestId('broadcast-stopped')
      await expect(desk.getByTestId('broadcast-strip-0')).toBeVisible()
      await expect(stopped).toBeHidden()

      // Its id is another one there, as another microphone of that model would have.
      plugSoundCards([{ ...MICROPHONE, id: 'mic-moved' }, LINE_IN])
      await expect(stopped).toHaveText(
        'No sound comes from USB microphone. The mix starts again once it is back. If it is in another socket now, choose it again in the channel’s settings.',
        { timeout: 30_000 },
      )
      await desk.getByTestId('broadcast-strip-0-select').click()
      await desk.getByTestId('broadcast-channel-settings').click()
      const source = page.getByTestId('broadcast-setting-source')
      await expect(source.locator('option:checked')).toHaveText(
        'Not plugged in: USB microphone',
      )
      await source.selectOption({ label: 'USB microphone' })
      await expect(stopped).toBeHidden({ timeout: 45_000 })
    } finally {
      await runTool(request, 'device_remove', { deviceId: id })
      plugSoundCards([MICROPHONE, LINE_IN])
      await runTool(request, 'mixer_inputs', { refresh: true })
      await runTool(request, 'broadcast_enable', {
        mixer: played?.id,
        enabled: true,
      })
    }
  })

  test('started with every microphone in another socket, the app names them all and says what to do', async ({
    browser,
    request,
  }) => {
    // Off meanwhile: this server's mixer plays the same cards.
    const [played] = await others(request)
    await runTool(request, 'broadcast_enable', {
      mixer: played?.id,
      enabled: false,
    })
    const server = new ExtraServer()
    const start = () =>
      server.start({ CHURCH_HUB_TEST_CARDS: TEST_SOUND_CARDS_FILE })
    try {
      await start()
      const first = await server.adminRequest()
      const { id } = await runTool<{ id: string }>(first, 'mixer_create', {
        name: 'Pulpit',
        inputs: [{ device: 'test:mic' }, { device: 'test:line' }],
      })
      await runTool(first, 'broadcast_enable', { mixer: id, enabled: true })
      await first.dispose()
      await server.stop()

      // As when the hub they are in goes in another port.
      plugSoundCards([
        { ...MICROPHONE, id: 'mic-moved' },
        { ...LINE_IN, id: 'line-moved' },
      ])
      await start()
      const admin = await server.adminRequest()
      const context = await browser.newContext({
        baseURL: server.baseURL,
        storageState: await admin.storageState(),
      })
      const page = await context.newPage()
      await setAppLanguage(page, 'en')
      await page.goto(`/mixing?view=mixer&mixer=${id}`)
      await expect(page.getByTestId('broadcast-stopped')).toHaveText(
        'No sound comes from USB microphone and Line in. The mix starts again once one of them is back. If they are in other sockets now, choose them again in the channels’ settings.',
      )
      await context.close()
      await admin.dispose()
    } finally {
      plugSoundCards([MICROPHONE, LINE_IN])
      await server.dispose()
      await runTool(request, 'mixer_inputs', { refresh: true })
      await runTool(request, 'broadcast_enable', {
        mixer: played?.id,
        enabled: true,
      })
    }
  })

  test('with no console chosen, it is heard in Monitor audio, and again once its cards are back', async ({
    page,
    request,
  }) => {
    for (const { kind, id } of await mixers(request)) {
      if (kind === 'console')
        await runTool(request, 'device_remove', { deviceId: id })
    }
    // Asked of the whole network, nobody answers: the test never meets a real mixer.
    await page.route('**/api/mixing/discover', (route) =>
      route.fulfill({ json: { data: [] } }),
    )
    await page.goto('/mixing/monitor')
    const mixer = page.getByTestId('monitor-virtual')
    await expect(page.getByTestId('monitor-no-mixer')).toBeVisible()
    const listen = mixer.getByRole('button', { name: /Small hall/ })
    await listen.click()
    await expect(page.getByTestId('monitor-now-label')).toHaveText('Small hall')
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.getByTestId('monitor-stop').click()

    // The page stays open all along.
    const isOff = mixer.getByTestId('monitor-virtual-open')
    plugSoundCards([])
    await expect(isOff).toBeVisible({ timeout: 20_000 })
    plugSoundCards([MICROPHONE, LINE_IN])
    await expect(listen).toBeEnabled({ timeout: 30_000 })
    await expect(isOff).toHaveCount(0)
  })

  test('it is renamed, removed after a question, and brought back with Undo', async ({
    page,
    request,
  }) => {
    const [mixer] = await others(request)
    await page.goto(`/mixing?view=mixer&mixer=${mixer?.id}`)
    // Its settings are its page in Settings › Mixing, not a window here.
    await selectAction(
      page,
      'mixing-actions-menu',
      'virtual-mixer-open-settings',
    )
    await expect(page).toHaveURL(`/settings/mixing/devices/${mixer?.id}`)
    const name = page.getByTestId('virtual-mixer-name')
    await name.fill('Youth hall')
    await name.press('Enter')
    await expect(
      page.getByRole('heading', { name: 'Youth hall', level: 1 }),
    ).toBeVisible()

    await page.getByTestId('virtual-mixer-remove').click()
    const question = page.getByTestId('virtual-mixer-remove-confirm')
    await expect(question).toContainText('Remove Youth hall?')
    // The list loses the mixer, and its settings go, before the answer is here.
    await page.route('**/api/mixing/tools/device_remove', async (route) => {
      const response = await route.fetch()
      await expect(page.getByTestId('virtual-mixer-name')).toHaveCount(0)
      await route.fulfill({ response })
    })
    await question.getByRole('button', { name: 'Remove' }).click()
    await expect.poll(() => others(request)).toEqual([])
    await expect(page).toHaveURL('/settings/mixing/devices')

    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect
      .poll(async () => (await others(request)).map((m) => m.name))
      .toEqual(['Youth hall'])
    await page.goto('/mixing?view=mixer')
    await expect(page.getByTestId('mixing-pane-changes')).toContainText(
      'Small hall · Mixer added',
    )
  })

  test('an empty mixer asks for this computer’s sounds, with no word of a console that isn’t there', async ({
    page,
    request,
  }) => {
    const { id } = await runTool<{ id: string }>(request, 'mixer_create', {
      name: 'Empty',
    })
    await page.goto(`/mixing?view=mixer&mixer=${id}`)
    const desk = page.getByTestId('broadcast-view')
    await expect(desk).toContainText("No sounds yet: add this computer's.")
    await expect(desk).not.toContainText('console')
    await expect(desk.getByTestId('virtual-add-inputs-empty')).toBeEnabled()
  })

  test('on a phone the window fits, its buttons stay in reach, and the new mixer opens in front', async ({
    browser,
  }) => {
    const phone = await browser.newContext({
      viewport: { width: 320, height: 667 },
      hasTouch: true,
      isMobile: true,
    })
    const page = await phone.newPage()
    // Romanian has the longer words.
    await setAppLanguage(page, 'ro')
    // From the mixer's selector, whose bar keeps its own words on one line.
    await page.goto('/mixing?view=mixer')
    // The pane tab open before hides the page: the new mixer must bring it back.
    await page.getByTestId('workspace-tab-changes').click()
    await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
    await page.getByTestId('mixing-console-badge').click()
    await page.getByTestId('mixer-picker-new-virtual').click()
    const window = page.getByTestId('new-virtual-mixer')
    const box = await window.boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(320)
    await expect(window.getByTestId('new-virtual-mixer-create')).toBeInViewport(
      { ratio: 1 },
    )
    const asked = await window.getByText(/^Ce sunete intră/).boundingBox()
    expect((asked?.x ?? 0) + (asked?.width ?? 999)).toBeLessThanOrEqual(320)
    const again = await window
      .getByTestId('virtual-inputs-look-again')
      .boundingBox()
    const beside = (asked?.x ?? 0) + (asked?.width ?? 999) <= (again?.x ?? 0)
    const under = (asked?.y ?? 0) + (asked?.height ?? 999) <= (again?.y ?? 0)
    expect(beside || under).toBe(true)
    const row = await window
      .getByTestId('virtual-input-test:mic')
      .getByRole('checkbox')
      .locator('xpath=ancestor::label')
      .boundingBox()
    expect(row?.height).toBeGreaterThanOrEqual(44)

    // A card with many inputs and a long name: each by its number, its bar still on the screen.
    plugSoundCards([MICROPHONE, LINE_IN, RACK])
    await window.getByTestId('virtual-inputs-look-again').click()
    await window.getByTestId('virtual-input-test:rack-open').click()
    const last = window.getByRole('checkbox', { name: 'Intrarea 18' })
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport({ ratio: 1 })
    const bar = await window
      .getByTestId('mixing-meter-input:test:rack:18')
      .boundingBox()
    expect((bar?.x ?? 0) + (bar?.width ?? 999)).toBeLessThanOrEqual(320)

    await window.getByTestId('new-virtual-mixer-name').fill('Tineret')
    await window.getByTestId('new-virtual-mixer-create').click()
    await expect(page.getByTestId('mixing-pane-changes')).toBeHidden()
    await expect(page.getByTestId('broadcast-view')).toBeVisible()
    await expect(page.getByTestId('mixing-console-badge')).toContainText(
      'Tineret',
    )

    // What sets it up is in the page's menu, and opens in front of whichever pane was open.
    await page.getByTestId('workspace-tab-changes').click()
    await selectAction(page, 'mixing-actions-menu', 'virtual-add-inputs-open')
    await expect(page.getByTestId('virtual-add-inputs')).toBeVisible()
    await expect(page.getByTestId('mixing-pane-changes')).toBeHidden()
    await page.keyboard.press('Escape')

    // Left with a window open, the desk comes back without it.
    await page.getByTestId('mixing-view-recordings').click()
    await page.getByTestId('mixing-view-mixer').click()
    await selectAction(page, 'mixing-actions-menu', 'broadcast-open-output')
    const output = page.getByTestId('broadcast-output')
    await expect(output).toBeVisible()
    await page.goBack()
    await expect(page.getByTestId('mixing-view-panel-recordings')).toBeVisible()
    await page.getByTestId('mixing-view-mixer').click()
    await expect(page.getByTestId('mixer-bar')).toBeVisible()
    await expect(output).toHaveCount(0)
    await phone.close()
  })
})
