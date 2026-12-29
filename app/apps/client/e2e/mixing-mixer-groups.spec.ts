import { OscClient } from '@church-hub/mixer-osc'
import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'

/**
 * The Mixer view on an X Air (an XR18 emulator on UDP): the desk's tabs, the
 * console's mute groups with the strips each holds, a DCA's channels alone,
 * its name and colour edited from its strip, its level while the desk is
 * shown, and Listen's dot and Stop while a solo is on. Every write is checked on the
 * console itself.
 */

test.describe.configure({ mode: 'serial' })
test.use({ viewport: { width: 1920, height: 1080 } })

let emulator: Xr18Emulator

const scene = (node: string) => emulator.mixer.scene.get(node) ?? []

async function consoleMetersStreaming(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/meters/streaming')).json()).data
    .console as boolean
}

test.describe('Mixing: mute groups, DCAs and solos on an X Air', () => {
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
    // One press away, on Groups, and never in the top bar.
    await page.getByTestId('mixing-strip-tab-groups').click()
    const group = page.getByTestId('mixing-mute-group-1')
    await expect(group).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByTestId('mixing-mute-group-1')).toBeInViewport()
    await expect(page.getByTestId('mixing-mute-group-4')).toBeInViewport()
    await expect(
      page.getByTestId('mixing-control-bar').getByTestId('mixing-mute-groups'),
    ).toHaveCount(0)
    // Each says which strips it holds.
    await expect(group).toContainText('Kick, Lead Vox')
    await expect(group).toHaveAccessibleDescription('Kick, Lead Vox')
    await expect(page.getByTestId('mixing-mute-group-2')).toContainText(
      'No channels',
    )

    const mark = page.getByTestId('mixing-muting-mark')
    await expect(mark).toHaveCount(0)
    await group.click()
    await expect(group).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(() => scene('/config/mute')[0]).toBe('ON')

    // From the other tabs too it shows that a group mutes, and which one.
    await page.getByTestId('mixing-strip-tab-channels').click()
    await expect(group).toHaveCount(0)
    await expect(mark).toBeVisible()
    const groups = page.getByTestId('mixing-strip-tab-groups')
    await expect(groups).toHaveAccessibleDescription('Mute groups on: 1')
    await groups.click()

    await group.click()
    await expect(group).toHaveAttribute('aria-pressed', 'false')
    await expect(mark).toHaveCount(0)
    await expect.poll(() => scene('/config/mute')[0]).toBe('OFF')
    await setMixingPane(page, 'changes', true)
    await expect(page.getByTestId('mixing-pane-changes')).toContainText(
      'Mute group 1',
    )
  })

  test('each tab shows its own strips beside Main, one press apart, and is remembered', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=mixer')
    const strips = async () =>
      (
        await page
          .getByTestId('mixing-desk')
          .locator('[data-strip-select]')
          .evaluateAll((names) => names.map((name) => name.dataset.testid))
      ).map((id) => id?.replace(/^mixing-strip-(.*)-select$/, '$1') ?? '')
    const tab = (id: string) => page.getByTestId(`mixing-strip-tab-${id}`)

    // Until someone chooses, the whole console, as before the tabs.
    await expect(tab('all')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('mixing-strip-dca/4-select')).toBeAttached()
    const all = await strips()
    // The main mix is pinned at the end.
    const main = all.at(-1)

    // Together the tabs hold every strip once; Main is on each.
    const found: string[] = []
    for (const id of ['channels', 'groups', 'outputs', 'effects']) {
      await tab(id).click()
      await expect(tab(id)).toHaveAttribute('aria-selected', 'true')
      const shown = await strips()
      expect(shown.at(-1), id).toBe(main)
      const own = shown.slice(0, -1)
      expect(own.length, id).toBeGreaterThan(0)
      found.push(...own)
    }
    expect([...found].sort()).toEqual(all.slice(0, -1).sort())

    // The arrow keys go along them, and move no strip's selection.
    await tab('effects').press('ArrowLeft')
    await expect(tab('outputs')).toBeFocused()
    const outputs = await strips()
    expect(outputs.every((id) => id === main || id.startsWith('bus/'))).toBe(
      true,
    )
    await expect(page.locator('[data-selected=true]')).toHaveCount(0)

    await page.reload()
    await expect(tab('outputs')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByTestId('mixing-strip-bus/1-select')).toBeVisible()
    expect(await strips()).toEqual(outputs)
  })

  for (const screen of [
    { on: 'a computer', width: 1440, height: 900 },
    { on: 'a phone', width: 390, height: 844 },
  ]) {
    test(`a DCA shows its channels alone, and Back brings the desk back, with no fader moved: on ${screen.on}`, async ({
      page,
    }) => {
      await page.setViewportSize(screen)
      await setAppLanguage(page, 'en')
      await page.goto('/mixing?view=mixer')
      const tabs = page.getByTestId('mixing-strip-tabs')
      await page.getByTestId('mixing-strip-tab-groups').click()
      const vox = page.getByTestId('mixing-strip-ch/13')
      const kick = page.getByTestId('mixing-strip-ch/01')
      await expect(vox).toHaveCount(0)
      const main = page.getByTestId('mixing-strip-lr')
      const before = await main.boundingBox()

      await page.getByTestId('mixing-dca-spill-1').click()
      await expect(vox).toBeVisible()
      await expect(kick).toHaveCount(0)
      const note = page.getByTestId('mixing-spill-note')
      await expect(note).toHaveText('Only the channels in DCA 1')
      // Said in the tabs' place, as none of them says what is on screen.
      await expect(tabs).toBeHidden()
      expect(await main.boundingBox()).toEqual(before)

      // Back, by the keyboard: it goes on from the tab that is open.
      await page.getByTestId('mixing-spill-end').press('Enter')
      await expect(note).toHaveCount(0)
      await expect(vox).toHaveCount(0)
      const groups = page.getByTestId('mixing-strip-tab-groups')
      await expect(groups).toHaveAttribute('aria-selected', 'true')
      await expect(groups).toBeFocused()

      await page.getByTestId('mixing-dca-spill-2').click()
      await expect(note).toHaveText('No channel is in DCA 2')
      // The same button ends it too.
      await page.getByTestId('mixing-dca-spill-2').click()
      await expect(tabs).toBeVisible()
    })
  }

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

  test('Listen has a dot only while the mixer’s headphones hear a channel alone, and Stop there turns every solo off', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const mark = page.getByTestId('mixing-solo-mark').filter({ visible: true })
    await expect(page.getByTestId('mixing-meter-dca/1')).toBeAttached()
    await expect(mark).toHaveCount(0)

    const sizes = [
      [390, 844],
      [1024, 768],
      [1280, 720],
      [1920, 1080],
    ] as const
    // A phone's layout and a computer's each have a desk of their own, and one takes the other's place just after the
    // resize: until then, the fader read is the one about to go.
    const resize = async (width: number, height: number) => {
      await page.setViewportSize({ width, height })
      await expect(page.getByTestId('workspace-panel-view')).toHaveCount(
        width < 1024 ? 0 : 1,
      )
    }
    const fader = async () => {
      const box = await page.getByTestId('mixing-strip-lr-fader').boundingBox()
      if (!box) throw new Error('the main fader is not on the screen')
      return box
    }
    const before: Record<number, Awaited<ReturnType<typeof fader>>> = {}
    for (const [width, height] of sizes) {
      await resize(width, height)
      before[width] = await fader()
    }

    // Solos pressed on the console itself (X AIR Edit, the desk).
    const desk = new OscClient('127.0.0.1', emulator.port)
    await desk.bind()
    try {
      desk.send('/-stat/solosw/01', 1)
      desk.send('/-stat/solosw/13', 1)
      desk.send('/-stat/solo', 1)
      await expect(mark).toHaveCount(1)
      // It comes and goes without moving a fader someone may be holding.
      for (const [width, height] of sizes) {
        await resize(width, height)
        await expect(mark).toHaveCount(1)
        expect(await fader(), `${width}`).toEqual(before[width])
      }
      await page.getByTestId('mixing-open-listen').click()
      await expect(page.getByTestId('monitor-on-mixer')).toBeVisible()
      await page.getByTestId('mixing-clear-solo').click()
      const solo = async (sw: string) =>
        (await desk.request(`/-stat/solosw/${sw}`)).args[0]
      await expect.poll(() => solo('01')).toBe(0)
      await expect.poll(() => solo('13')).toBe(0)
      // The console's "any solo" goes off with them.
      desk.send('/-stat/solo', 0)
      await expect(page.getByTestId('monitor-on-mixer')).toHaveCount(0)
      await expect(mark).toHaveCount(0)
    } finally {
      desk.close()
    }
  })
})
