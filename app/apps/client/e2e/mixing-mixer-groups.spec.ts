import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The Mixer view on an X Air (an XR18 emulator on UDP): the console's mute
 * groups as buttons with the strips each holds, a DCA's name and colour
 * edited from its strip, its level while the desk is shown, and Clear solo while a
 * solo is on. Every write is checked on the console itself.
 */

test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1920, height: 1080 } })

let emulator: Xr18Emulator

const scene = (node: string) => emulator.mixer.scene.get(node) ?? []

async function consoleMetersStreaming(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/meters/streaming')).json()).data
    .console as boolean
}

test.describe('Mixing: mute groups, DCAs and Clear solo on an X Air', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/01/config/name', 'Kick')
    emulator.mixer.send('/ch/13/config/name', 'Lead Vox')
    // Kick and Lead Vox in mute group 1, Lead Vox in DCA 1 too.
    emulator.mixer.send('/ch/01/grp/mute', 1)
    emulator.mixer.send('/ch/13/grp/mute', 1)
    emulator.mixer.send('/ch/13/grp/dca', 1)
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('a mute group mutes and unmutes on the console, naming its strips', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=mixer')
    const group = page.getByTestId('mixing-mute-group-1')
    await expect(group).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('mixing-mute-group-4')).toBeVisible()
    // In the control bar, so the strips keep that row's height; each group
    // names its strips on hover and to a screen reader.
    await expect(
      page.getByTestId('mixing-control-bar').getByTestId('mixing-mute-groups'),
    ).toBeVisible()
    await expect(group).toHaveAccessibleDescription('1: Kick, Lead Vox')
    await expect(group).toHaveAttribute('data-tooltip', '1: Kick, Lead Vox')

    await group.click()
    await expect(group).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => scene('/config/mute')[0]).toBe('ON')

    await group.click()
    await expect(group).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(() => scene('/config/mute')[0]).toBe('OFF')
    await expect(page.getByTestId('mixing-pane-changes')).toContainText(
      'Mute group 1',
    )
  })

  test("a DCA's name and colour are edited from its strip, its meter streamed while shown", async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=mixer')
    // An X Air reports its DCAs' levels: streamed only while the desk is shown.
    for (const dca of [1, 2, 3, 4]) {
      await expect(page.getByTestId(`mixing-meter-dca/${dca}`)).toBeAttached()
    }
    await expect.poll(() => consoleMetersStreaming(request)).toBe(true)

    await page.getByTestId('mixing-strip-dca/1-edit').click()
    const panel = page.getByTestId('mixing-dca-edit')
    await expect(panel).toBeVisible()
    await panel.getByTestId('mixing-dca-edit-name').fill('Band')
    await panel.getByTestId('mixing-dca-edit-name').press('Enter')
    await panel.getByTestId('mixing-dca-edit-color').selectOption('RDi')

    const dca = async () =>
      (await (await request.get('/api/mixing/state')).json()).data.dcas[0]
    await expect
      .poll(async () => {
        const { name, color } = await dca()
        return { name, color }
      })
      .toEqual({ name: 'Band', color: 'RDi' })
    expect(scene('/dca/1/config').join(' ')).toContain('Band')
    await expect(page.getByTestId('mixing-strip-dca/1-select')).toContainText(
      'Band',
    )
  })

  test('Clear solo turns every solo off, and shows only while one is on', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const clear = page.getByTestId('mixing-clear-solo')
    await expect(page.getByTestId('mixing-mute-groups')).toBeVisible()
    await expect(clear).toHaveCount(0)

    // Solos pressed on the console itself (X AIR Edit, the desk).
    const desk = new OscClient('127.0.0.1', emulator.port)
    await desk.bind()
    try {
      desk.send('/-stat/solosw/01', 1)
      desk.send('/-stat/solosw/13', 1)
      desk.send('/-stat/solo', 1)
      await expect(clear).toBeVisible({ timeout: 10_000 })
      await clear.click()
      const solo = async (sw: string) =>
        (await desk.request(`/-stat/solosw/${sw}`)).args[0]
      await expect.poll(() => solo('01')).toBe(0)
      await expect.poll(() => solo('13')).toBe(0)
      // The console's "any solo" goes off with them.
      desk.send('/-stat/solo', 0)
      await expect(clear).toHaveCount(0, { timeout: 10_000 })
    } finally {
      desk.close()
    }
  })
})
