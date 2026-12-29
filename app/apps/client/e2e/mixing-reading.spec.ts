import { OscClient } from '@church-hub/mixer-osc'
import { startXr18Emulator } from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFlakyNetwork } from './helpers/flaky-network'
import { forgetSimulatedMixers } from './helpers/forget-simulated-mixers'

test.afterEach(({ request }) => forgetSimulatedMixers(request))

/**
 * While a mixer is read, Mixer says so: no faders at all the first time, and
 * the ones from before frozen once it is back from a drop, until every one is
 * as the mixer has it.
 */
test('Mixer says the mixer is being read, and shows its faders only once they are its own', async ({
  page,
  request,
}) => {
  const xr18 = await startXr18Emulator({ port: 0 })
  const network = await startFlakyNetwork(xr18.port)
  const hand = new OscClient('127.0.0.1', xr18.port)
  await hand.bind()
  const move = (db: number) =>
    hand.sendFloat('/ch/02/mix/fader', (db + 30) / 40)
  move(-5)
  /** Holds back the mixer's answers until `release`: a read that takes long. */
  let release = () => {}
  const hold = () => {
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    xr18.onRead = () => held
  }
  const level = page.getByTestId('mixing-strip-ch/02-level')
  const fader = page.getByTestId('mixing-strip-ch/02-fader')
  try {
    await setAppLanguage(page, 'en')
    await request.post('/api/mixing/disconnect')
    await page.goto('/mixing')
    hold()
    const connecting = request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: network.port },
    })
    await expect(page.getByText('Reading the mixer…').first()).toBeVisible()
    await expect(fader).toHaveCount(0)
    release()
    await connecting
    await expect(level).toHaveText(/-5\.0/)
    await expect(fader).toBeEnabled()

    network.isDown = true
    move(0)
    await expect(page.getByTestId('mixing-frozen-notice')).toBeVisible()
    await expect(fader).toBeDisabled()
    hold()
    network.isDown = false
    await expect(page.getByTestId('mixing-reading-notice')).toBeVisible()
    await expect(fader).toBeDisabled()
    // The page is told of the strips late, as over a slow Wi-Fi.
    await page.route('**/api/mixing/state', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      await route.continue()
    })
    // What the level says at the moment the fader can be moved again.
    const levelOnceFree = page.evaluate(
      () =>
        new Promise((resolve) => {
          const at = (part: string) =>
            document.querySelector(`[data-testid="mixing-strip-ch/02-${part}"]`)
          const look = () => {
            const fader = at('fader')
            if (!fader || fader.ariaDisabled === 'true')
              return requestAnimationFrame(look)
            resolve(at('level')?.textContent)
          }
          look()
        }),
    )
    release()
    expect(await levelOnceFree).toMatch(/0\.0/)
    await expect(page.getByTestId('mixing-reading-notice')).toHaveCount(0)
  } finally {
    release()
    await request.post('/api/mixing/disconnect')
    hand.close()
    await network.close()
    await xr18.close()
  }
})
