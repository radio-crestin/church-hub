import {
  type APIRequestContext,
  expect,
  type Page,
  type Route,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Undo and Redo pressed before the page has read its last change back, as on
 * a slow computer or a phone on slow Wi-Fi: they take back the last change
 * made on this screen, or nothing, and say why; never an older one. An undo
 * that would remove a mixer asks first.
 */

/** On a slow connection each request takes this long to get there. */
const SLOW_MS = 700
const KICK = 1
const LEAD_VOX = 13
const UNDO = 'ControlOrMeta+KeyZ'
const REDO = 'ControlOrMeta+Shift+KeyZ'

interface Logged {
  id: number
  groupId: string
  source: string
  undoneBy: number | null
  change: { target: { kind: string; number?: number }; param: string }
}

async function log(request: APIRequestContext): Promise<Logged[]> {
  const res = await request.get('/api/mixing/changes?limit=50')
  expect(res.ok()).toBe(true)
  return (await res.json()).data.changes
}

async function setOn(request: APIRequestContext, number: number, on: boolean) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: [
        { target: { kind: 'channel', number }, param: 'on', value: on },
      ],
    },
  })
  expect(res.ok(), await res.text()).toBe(true)
}

/** Whether each channel is on, as the mixer has it. */
async function isOn(request: APIRequestContext, number: number) {
  const res = await request.get('/api/mixing/state')
  const { channels } = (await res.json()).data as {
    channels: { number: number; on: boolean }[]
  }
  return channels.find((channel) => channel.number === number)?.on
}

async function practiceMixers(request: APIRequestContext): Promise<string[]> {
  const res = await request.get('/api/mixing/consoles')
  const { consoles } = (await res.json()).data as {
    consoles: { id: string; kind: string }[]
  }
  return consoles.filter((c) => c.kind === 'practice').map((c) => c.id)
}

const undo = (page: Page) => page.getByTestId('mixing-undo')
const redo = (page: Page) => page.getByTestId('mixing-redo')
const mute = (page: Page, channel: number) =>
  page.getByTestId(`mixing-strip-ch/${String(channel).padStart(2, '0')}-mute`)
const removal = (page: Page) => page.getByTestId('mixing-undo-removes-mixer')

/** Every Mixing request of this page takes its time from now on. */
async function slowConnection(page: Page) {
  await page.route('**/api/mixing/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, SLOW_MS))
    await route.continue()
  })
}

/** Holds the page's writes of the mix until the returned function answers them. */
async function holdWrites(
  page: Page,
  answer = (route: Route) => route.continue(),
) {
  let letGo = () => {}
  const held = new Promise<void>((resolve) => {
    letGo = resolve
  })
  await page.route('**/api/mixing/apply', async (route) => {
    await held
    await answer(route)
  })
  return letGo
}

/** Undo or Redo said that it did nothing. */
const saysWhy = async (page: Page) =>
  (await page.getByText(/^Nothing (undone|redone)/).count()) > 0

/** The Undo just pressed is over: it took something back, or said why not. */
const settled = async (page: Page, request: APIRequestContext) =>
  (await log(request))[0]?.source === 'undo' || (await saysWhy(page))

test.describe('Mixing: Undo pressed right after a change', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    // The older change, which an Undo that is wrong would take back.
    await setOn(request, KICK, false)
    await page.goto('/mixing?view=mixer')
    await expect(undo(page)).toHaveAccessibleName(/^Undo Kick · /)
  })

  test.afterAll(async ({ request }) => {
    // A line check left running would open the panel of the next spec that uses it.
    const started = await request.post('/api/mixing/tools/app_signal_sessions')
    for (const { id, status } of (await started.json()).data) {
      if (status !== 'active') continue
      await request.post('/api/mixing/tools/signal_phone_update', {
        data: { sessionId: id, status: 'cancelled' },
      })
    }
    await request.post('/api/mixing/disconnect')
  })

  for (const how of ['button', 'keys'] as const) {
    test(`on a slow connection it takes back that change, never the one before (${how})`, async ({
      page,
      request,
    }) => {
      await slowConnection(page)
      await mute(page, LEAD_VOX).click()
      if (how === 'button') await undo(page).click()
      else {
        await page.evaluate(() =>
          (document.activeElement as HTMLElement | null)?.blur(),
        )
        await page.keyboard.press(UNDO)
      }
      await expect
        .poll(async () => {
          const [last, before] = await log(request)
          return [last?.source, before?.change.target.number, before?.undoneBy]
        })
        .toEqual(['undo', LEAD_VOX, expect.any(Number)])
      expect(await isOn(request, LEAD_VOX)).toBe(true)
      expect(await isOn(request, KICK)).toBe(false)
      await expect(redo(page)).toBeEnabled()
      await expect(undo(page)).toHaveAccessibleName(/^Undo Kick · /)
    })
  }

  test('right after the mouse wheel moved a fader it puts it back for good', async ({
    page,
    request,
  }) => {
    const levelOf = async () => {
      const res = await request.get('/api/mixing/state')
      const { channels } = (await res.json()).data as {
        channels: { number: number; level: number }[]
      }
      return channels.find(({ number }) => number === LEAD_VOX)?.level
    }
    const was = await levelOf()
    const fader = page.getByTestId(`mixing-strip-ch/${LEAD_VOX}-fader`)
    await fader.focus()
    await fader.hover()
    await page.mouse.wheel(0, 100)
    await expect.poll(levelOf).not.toBe(was)
    await undo(page).click()
    await expect.poll(async () => (await log(request))[0]?.source).toBe('undo')
    // A wheel's move ends 400 ms after its last step: nothing is written again then.
    await page.waitForTimeout(700)
    expect(await levelOf()).toBeCloseTo(was as number, 1)
    expect((await log(request))[0]?.source).toBe('undo')
  })

  test('while the change is on its way the button never names the older one, and takes back only what was made here', async ({
    page,
    request,
  }) => {
    const letGo = await holdWrites(page)
    await mute(page, LEAD_VOX).click()
    await expect(undo(page)).toHaveAccessibleName(/^Undo the last change/)
    // Someone else's change comes first, and is the log's newest or not: it isn't this screen's.
    await undo(page).click()
    await setOn(request, 2, false)
    letGo()
    await expect.poll(async () => (await log(request))[0]?.source).toBe('undo')
    expect(await isOn(request, LEAD_VOX)).toBe(true)
    expect(await isOn(request, KICK)).toBe(false)
    expect(await isOn(request, 2)).toBe(false)
  })

  test('a change the mixer refused: nothing is undone, and it says why', async ({
    page,
    request,
  }) => {
    const letGo = await holdWrites(page, (route) =>
      route.fulfill({ status: 502, json: { error: 'No answer' } }),
    )
    await mute(page, LEAD_VOX).click()
    await undo(page).click()
    letGo()
    await expect(
      page.getByText(
        'Nothing undone: your last change didn’t reach the mixer.',
      ),
    ).toBeVisible()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Kick · /)
    expect(await isOn(request, KICK)).toBe(false)
    expect((await log(request))[0]?.source).toBe('operator')
  })

  test('two changes that reach the mixer in the other order: the last one made goes back', async ({
    page,
    request,
  }) => {
    const letGo = await holdWrites(page)
    await mute(page, 2).click()
    // The next one isn't held: it is there, and read back, before the first.
    await page.unroute('**/api/mixing/apply')
    await mute(page, LEAD_VOX).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
    await expect(undo(page)).toHaveAccessibleName(/^Undo the last change/)
    await undo(page).click()
    letGo()
    await expect.poll(async () => (await log(request))[0]?.source).toBe('undo')
    expect(await isOn(request, LEAD_VOX)).toBe(true)
    expect(await isOn(request, 2)).toBe(false)
    expect(await isOn(request, KICK)).toBe(false)
  })

  test('a change whose answer was lost: Undo leaves the older one, says so, then names the lost one', async ({
    page,
    request,
  }) => {
    let answerLog = () => {}
    const heldLog = new Promise<void>((resolve) => {
      answerLog = resolve
    })
    await page.route('**/api/mixing/changes?*', async (route) => {
      await heldLog
      await route.continue()
    })
    await page.route('**/api/mixing/apply', async (route) => {
      await route.fetch()
      await route.abort()
    })
    await mute(page, LEAD_VOX).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
    await expect(undo(page)).toHaveAccessibleName(/^Undo the last change/)
    await undo(page).click()
    await expect(
      page.getByText(/^Nothing undone: no answer came about your last change/),
    ).toBeVisible()
    answerLog()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Lead Vox · /)
    await expect(undo(page)).toBeEnabled()
    expect(await isOn(request, KICK)).toBe(false)
    await undo(page).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(true)
    expect(await isOn(request, KICK)).toBe(false)
  })

  test('the keys pressed again while an undo is on its way say so, and take back nothing more', async ({
    page,
    request,
  }) => {
    await mute(page, LEAD_VOX).click()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Lead Vox · /)
    await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    )
    await slowConnection(page)
    await page.keyboard.press(UNDO)
    await page.keyboard.press(REDO)
    await expect(
      page.getByText(/^The last Undo or Redo is still on its way/),
    ).toBeVisible()
    await expect(redo(page)).toBeEnabled()
    expect(await isOn(request, LEAD_VOX)).toBe(true)
    expect(await isOn(request, KICK)).toBe(false)
    await page.keyboard.press(REDO)
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
  })

  test('Redo right after a new change brings nothing back over it, and says so; right after an undo it brings that one back', async ({
    page,
    request,
  }) => {
    await undo(page).click()
    await expect(redo(page)).toBeEnabled()
    expect(await isOn(request, KICK)).toBe(true)

    await slowConnection(page)
    await mute(page, LEAD_VOX).click()
    await redo(page).click()
    await expect(
      page.getByText('Nothing redone: something changed since that undo.'),
    ).toBeVisible()
    expect(await isOn(request, KICK)).toBe(true)
    expect(await isOn(request, LEAD_VOX)).toBe(false)

    await expect(undo(page)).toBeEnabled()
    await undo(page).click()
    await expect(redo(page)).toBeEnabled()
    expect(await isOn(request, LEAD_VOX)).toBe(true)
    await redo(page).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
    expect(await isOn(request, KICK)).toBe(true)
  })

  test('an undo that would remove the mixer asks first; kept, nothing changes', async ({
    page,
    request,
  }) => {
    const before = await practiceMixers(request)
    expect(before).toHaveLength(1)
    // Back past the one change made on it: the next is the mixer's own adding.
    await undo(page).click()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Practice mixer · /)
    await expect(undo(page)).toBeEnabled()
    await undo(page).click()
    await expect(removal(page)).toContainText('Remove Practice mixer?')
    expect(await practiceMixers(request)).toEqual(before)
    await removal(page).getByRole('button', { name: 'Keep it' }).click()
    await expect(removal(page)).toHaveCount(0)
    expect(await practiceMixers(request)).toEqual(before)

    await undo(page).click()
    await removal(page).getByRole('button', { name: 'Remove' }).click()
    await expect.poll(() => practiceMixers(request)).toEqual([])
  })

  test('right after the mixer is added, a mute and Undo take back the mute, and the mixer stays', async ({
    page,
    request,
  }) => {
    await undo(page).click()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Practice mixer · /)
    await expect(undo(page)).toBeEnabled()
    await slowConnection(page)
    await mute(page, LEAD_VOX).click()
    await undo(page).click()
    await expect
      .poll(async () => {
        const [last, one] = await log(request)
        return [last?.source, one?.undoneBy === last?.id]
      })
      .toEqual(['undo', true])
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(true)
    await expect(removal(page)).toHaveCount(0)
    expect(await practiceMixers(request)).toHaveLength(1)
  })

  test('a change whose answer was lost on the way back: Undo never takes back the one before it', async ({
    page,
    request,
  }) => {
    await page.route('**/api/mixing/changes?*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 5 * SLOW_MS))
      await route.continue()
    })
    // The mixer gets the change; this page never hears that it did.
    const lost = page.waitForEvent('requestfailed', (failed) =>
      failed.url().endsWith('/api/mixing/apply'),
    )
    await page.route('**/api/mixing/apply', async (route) => {
      await route.fetch()
      await route.abort()
    })
    await mute(page, LEAD_VOX).click()
    await lost
    expect(await isOn(request, LEAD_VOX)).toBe(false)
    await undo(page).click()
    await expect.poll(() => settled(page, request)).toBe(true)
    expect(await isOn(request, KICK)).toBe(false)
  })

  test('two changes that reach the mixer the other way round: Undo takes back the one made last here', async ({
    page,
    request,
  }) => {
    let letFirstGo = () => {}
    const secondIsIn = new Promise<void>((resolve) => {
      letFirstGo = resolve
    })
    let isFirst = true
    await page.route('**/api/mixing/apply', async (route) => {
      if (isFirst) {
        isFirst = false
        await secondIsIn
      }
      await route.continue()
    })
    await mute(page, 2).click()
    await mute(page, LEAD_VOX).click()
    await undo(page).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
    letFirstGo()
    await expect.poll(() => settled(page, request)).toBe(true)
    // Either the last one goes back, or nothing does.
    expect(await isOn(request, 2)).toBe(false)
  })

  test('while a line check waits for the phone, Undo still takes back a mute', async ({
    page,
    request,
  }) => {
    await page.goto('/mixing?view=rooms')
    await page.getByTestId('room-tab-cables').click()
    await page.getByTestId('line-check-start').click()
    const session = page.getByTestId('line-check-session').first()
    // The desk listens until the phone answers: minutes, by design.
    const listening = page.waitForRequest('**/tools/signal_phone_check')
    await session.getByTestId('line-check-listen').click()
    await listening
    await page
      .getByRole('tab', { name: /^Mixer/ })
      .first()
      .click()
    await mute(page, LEAD_VOX).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(false)
    await undo(page).click()
    await expect.poll(() => isOn(request, LEAD_VOX)).toBe(true)
    expect(await isOn(request, KICK)).toBe(false)
  })

  test('Redo by its keys while the undo is still on its way brings it back, or says why not', async ({
    page,
    request,
  }) => {
    await mute(page, LEAD_VOX).click()
    await expect(undo(page)).toHaveAccessibleName(/^Undo Lead Vox · /)
    await slowConnection(page)
    await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.blur(),
    )
    await page.keyboard.press(UNDO)
    await page.keyboard.press(REDO)
    await expect
      .poll(async () => {
        const backward = (await log(request)).filter(
          ({ source }) => source === 'undo',
        )
        const isRedone =
          backward.length === 2 && !(await isOn(request, LEAD_VOX))
        return isRedone || (await saysWhy(page))
      })
      .toBe(true)
  })
})
