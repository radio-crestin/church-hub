import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { type FakeObsSync, startFakeObsSync } from './helpers/fake-obs-sync'
import { connectMixAndObs, MIX, mixInObs } from './helpers/mix-in-obs'
import { runTool } from './helpers/mixing-tool'
import { plugSoundCards } from './helpers/sound-cards'

/**
 * A virtual mixer's desk sets OBS up for it (CH-421): it says what OBS plays, "Use in OBS" says what it will add and
 * mute before it does it, connects OBS first when it isn't, and "Put OBS back" returns its earlier sound. A mixer
 * without inputs offers neither, and one that OBS plays isn't heard on a computer whose sound OBS records. On a phone
 * nothing runs off the side. The switch itself: mixing-virtual-mixer-in-obs.api.
 */

test.describe.configure({ mode: 'serial' })

const STRAIGHT = 'OBS gets its sound straight from the console.'

let obs: FakeObsSync
let disconnect: (request: APIRequestContext) => Promise<void>
const mix = mixInObs(() => obs)
const heardNow = () => obs.heard.at(-1)?.names

async function openDesk(page: Page, mixer: string) {
  await setAppLanguage(page, 'en')
  await page.goto(`/mixing?view=mixer&mixer=${mixer}`)
  const bar = page.getByTestId('mixer-in-obs')
  await expect(bar).toBeVisible({ timeout: 15_000 })
  return bar
}

test.describe('Mixing: a virtual mixer’s desk and OBS', () => {
  let small = ''
  let empty = ''

  test.beforeAll(async ({ request }) => {
    plugSoundCards([
      {
        id: 'microphone',
        name: 'USB microphone',
        inputs: 1,
        rate: 48_000,
        hz: 440,
        db: -12,
      },
    ])
    obs = await startFakeObsSync()
    disconnect = await connectMixAndObs(request, obs)
    const create = async (name: string, inputs: object[]) =>
      (
        await runTool<{ id: string }>(request, 'mixer_create', {
          name,
          inputs,
        })
      ).id
    small = await create('Small hall', [{ device: 'test:microphone' }])
    empty = await create('Empty', [])
  })

  test.afterAll(async ({ request }) => {
    await mix.stop(request)
    await disconnect(request)
    for (const deviceId of [small, empty])
      await runTool(request, 'device_remove', { deviceId })
    plugSoundCards([])
    await obs.close()
  })

  test('a mixer without inputs says what it needs first', async ({ page }) => {
    const bar = await openDesk(page, empty)
    await expect(bar).toContainText('Add an input first.')
    await expect(bar.getByTestId('mixer-use-in-obs')).toBeDisabled()
    await expect(bar.getByTestId('mixer-listen')).toHaveCount(0)
  })

  test('OBS is connected first, then asked about, and plays the mixer', async ({
    page,
    request,
  }) => {
    await request.post('/api/livestream/obs/disconnect')
    const bar = await openDesk(page, small)
    const state = bar.getByTestId('mixer-in-obs-state')
    await expect(state).toHaveText('OBS isn’t connected.')
    await bar.getByTestId('mixer-use-in-obs').click()

    const ask = page.getByTestId('obs-sound-confirm')
    await expect(ask).toContainText('Use Small hall in OBS?', {
      timeout: 15_000,
    })
    await expect(ask).toContainText('Small hall is added to every scene.')
    await expect(ask).toContainText('Mixer (X32 USB)')
    await ask.getByRole('button', { name: 'Cancel' }).click()
    await expect(ask).toBeHidden()
    await expect(state).toHaveText(STRAIGHT)
    expect(obs.inputs.map((i) => i.inputName)).not.toContain(MIX)

    await bar.getByTestId('mixer-use-in-obs').click()
    await ask.getByRole('button', { name: 'Use in OBS' }).click()
    await mix.play(request)
    await expect(state).toHaveText('OBS is playing this mixer.')
    await expect(bar.getByTestId('mixer-use-in-obs')).toHaveCount(0)
    expect(heardNow()).toEqual([MIX])
  })

  test('OBS records this computer too: the mixer isn’t played here, or OBS would hear it twice', async ({
    page,
  }) => {
    const bar = await openDesk(page, small)
    const computer = obs.inputs.find((i) => i.inputName === 'Desktop Audio')
    if (!computer) throw new Error('The stand-in OBS records no computer')
    const error = bar.getByTestId('mixer-in-obs-error')
    const player = bar.getByTestId('monitor-now')

    await bar.getByTestId('mixer-listen').click()
    await expect(error).toContainText('mute “Desktop Audio” in OBS')
    await expect(player).toHaveCount(0)

    computer.muted = true
    await bar.getByTestId('mixer-listen').click()
    await expect(player.getByTestId('monitor-now-label')).toHaveText(
      'Small hall',
    )
    await expect(error).toHaveCount(0)
    computer.muted = false

    // OBS settings name it too.
    await page.goto('/settings/livestream/obs')
    await expect(page.getByTestId('obs-sound-church-hub')).toHaveAccessibleName(
      /^Small hall/,
    )
  })

  test('another mixer’s desk says which one OBS plays; on a phone it fits', async ({
    browser,
  }) => {
    const phone = await browser.newContext({
      viewport: { width: 375, height: 667 },
      hasTouch: true,
    })
    const page = await phone.newPage()
    const bar = await openDesk(page, 'virtual')
    await expect(bar.getByTestId('mixer-in-obs-state')).toHaveText(
      'OBS is playing Small hall.',
    )
    const box = await bar.boundingBox()
    expect(box?.x).toBeGreaterThanOrEqual(0)
    expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(375)
    const use = await bar.getByTestId('mixer-use-in-obs').boundingBox()
    expect(use?.height).toBeGreaterThanOrEqual(44)
    await phone.close()
  })

  test('Put OBS back returns the sound it had', async ({ page, request }) => {
    const bar = await openDesk(page, small)
    await bar.getByTestId('obs-sound-put-back').click()
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Put OBS back' })
      .click()
    await expect(bar.getByTestId('mixer-in-obs-state')).toHaveText(STRAIGHT, {
      timeout: 15_000,
    })
    await expect(bar.getByTestId('obs-sound-put-back')).toHaveCount(0)
    expect(obs.inputs.map((i) => i.inputName)).not.toContain(MIX)
    await mix.stop(request)
  })
})
