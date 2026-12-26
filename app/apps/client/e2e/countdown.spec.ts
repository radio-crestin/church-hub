import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  countdownConfig,
  forgetCountdownSetting,
  shownContent,
  turnCountdown,
} from './helpers/countdown'

/**
 * The countdown before the service (T-407), as people see it: nothing of it
 * until it is turned on in Settings, the same time on every screen, slides
 * whose words keep clear of it, and the Control Room's hold on it.
 */

const MINUTE = 60_000
const LONG_VERSE =
  'Do not worry about anything, but pray and ask God for everything you need, always giving thanks. And God’s peace, which is so great we cannot understand it, will keep your hearts and minds in Christ Jesus.'

let screenId: number

test.beforeEach(async ({ page, request }) => {
  await setAppLanguage(page, 'en')
  const screen = await request.post('/api/screens', {
    data: { name: `E2E Countdown ${Date.now()}`, type: 'primary' },
  })
  screenId = (await screen.json()).data.id
})

test.afterEach(async ({ request }) => {
  await request.post('/api/schedules/automation/stop')
  await request.post('/api/presentation/clear-temporary')
  await forgetCountdownSetting(request)
  await request.delete(`/api/screens/${screenId}`)
})

/** Shows a countdown of its own; ten minutes unless told otherwise. */
async function show(
  request: APIRequestContext,
  change: Record<string, unknown> = {},
) {
  const res = await request.post('/api/countdown', {
    data: { config: countdownConfig(change) },
  })
  expect(res.ok(), await res.text()).toBeTruthy()
}

const timeOn = (page: Page) => page.getByTestId('countdown-time')

/** The seconds a page shows, "09:42" as 582. */
async function secondsOn(page: Page): Promise<number> {
  const [minutes = 0, seconds = 0] = (await timeOn(page).innerText())
    .trim()
    .split(':')
    .map(Number)
  return minutes * 60 + seconds
}

async function secondsLeft(request: APIRequestContext): Promise<number> {
  const { content } = await shownContent(request)
  return (content!.countdown!.endsAt - Date.now()) / 1000
}

test('nothing of it shows until it is turned on in Settings, and turned off it is gone', async ({
  page,
  request,
}) => {
  const presentation = await request.post('/api/schedules', {
    data: { title: `E2E Countdown ${Date.now()}` },
  })
  const { id } = (await presentation.json()).data
  const button = page.getByTestId('control-room-countdown')
  const option = page.getByTestId('add-schedule-item-countdown')
  const openAddMenu = async () => {
    await page.goto(`/schedules/${id}`)
    await page.getByTestId('schedule-add-item').first().click()
    await expect(page.getByTestId('add-schedule-item-verses')).toBeVisible()
  }

  await test.step('a church that never touched it', async () => {
    await page.goto('/present')
    await expect(page.getByTestId('control-room-panel')).toBeVisible()
    await page.goto('/settings/presentations')
    await expect(page.getByTestId('presentations-countdown')).not.toBeChecked()
    await page.goto('/present')
    await expect(page.getByTestId('control-room-panel')).toBeVisible()
    await expect(button).toHaveCount(0)
    await openAddMenu()
    await expect(option).toHaveCount(0)
  })

  await test.step('turned on, it is offered in both places', async () => {
    await page.goto('/settings/presentations')
    await page.getByTestId('presentations-countdown').click()
    await expect(page.getByTestId('presentations-countdown')).toBeChecked()
    await openAddMenu()
    await expect(option).toBeVisible()
    await page.goto('/present')
    await expect(button).toBeVisible()
  })

  await test.step('turned off while one runs, it leaves the screens', async () => {
    await show(request)
    await expect(page.getByTestId('countdown-bar')).toBeVisible()
    await turnCountdown(request, false)
    await expect(page.getByTestId('countdown-bar')).toHaveCount(0)
    await expect(page.getByTestId('countdown-overlay')).toHaveAttribute(
      'data-shown',
      'false',
    )
    await page.reload()
    await expect(page.getByTestId('control-room-panel')).toBeVisible()
    await expect(button).toHaveCount(0)
  })
})

test('the settings search finds its switch by the words people use, and opens it there', async ({
  page,
}) => {
  const label = {
    en: 'Countdown before the service',
    ro: 'Numărătoare inversă înainte de slujbă',
  }
  const searches = {
    en: ['countdown', 'timer', 'before the service'],
    ro: ['numărătoare', 'cronometru', 'înainte de serviciu'],
  }
  for (const language of ['en', 'ro'] as const) {
    await setAppLanguage(page, language)
    for (const words of searches[language]) {
      await test.step(`${language}: ${words}`, async () => {
        await page.goto('/settings/appearance')
        await page.getByTestId('settings-search').fill(words)
        await page
          .getByTestId('settings-search-results')
          .getByRole('button', { name: label[language] })
          .click()
        await expect(page).toHaveURL(/\/settings\/presentations$/)
        await expect(page.locator('[data-search-highlight]')).toHaveText(
          label[language],
        )
        await expect(page.getByTestId('presentations-countdown')).toBeVisible()
      })
    }
  }

  await test.step("the screens' clock is still found by its own word, alone", async () => {
    await setAppLanguage(page, 'en')
    await page.goto('/settings/appearance')
    await page.getByTestId('settings-search').fill('clock')
    const found = page
      .getByTestId('settings-search-results')
      .getByRole('button')
    await expect(found).toHaveCount(1)
    await expect(found).toContainText('Screens')
  })
})

test('every screen shows the same time, whatever its own clock says, and after it reconnects', async ({
  browser,
  page,
  request,
}) => {
  await turnCountdown(request, true)
  await page.goto('/')
  const storageState = await page.context().storageState()
  const right = await browser.newPage({ storageState })
  const wrong = await browser.newPage({ storageState })
  try {
    // This device's clock is twelve minutes ahead of the church computer's:
    // by its own, the ten minutes are over.
    await wrong.addInitScript((ahead) => {
      const now = Date.now
      Date.now = () => now() + ahead
    }, 12 * MINUTE)
    let drop = () => {}
    let isDown = false
    await wrong.routeWebSocket(/\/ws(\?|$)/, async (socket) => {
      if (isDown) return socket.close()
      const server = socket.connectToServer()
      // It learns the right time only after it first drew the countdown.
      server.onMessage((message) => {
        const isPong = String(message).includes('"pong"')
        setTimeout(() => socket.send(message), isPong ? 1500 : 0)
      })
      drop = () => void socket.close()
    })
    await show(request)
    await right.goto(`/screen/${screenId}`)
    await wrong.goto(`/screen/${screenId}`)

    const bothRight = async () => {
      const left = await secondsLeft(request)
      const shown = [await secondsOn(right), await secondsOn(wrong)]
      return shown.every((seconds) => Math.abs(seconds - left) < 2)
    }
    await expect.poll(bothRight).toBe(true)

    // Moved while one screen is away: it keeps counting, and is right again.
    isDown = true
    drop()
    await request.patch('/api/countdown', { data: { addSeconds: -120 } })
    await expect
      .poll(async () => (await secondsOn(right)) - (await secondsLeft(request)))
      .toBeLessThan(2)
    expect((await secondsOn(wrong)) - (await secondsOn(right))).toBeGreaterThan(
      100,
    )
    isDown = false
    await expect.poll(bothRight, { timeout: 30_000 }).toBe(true)

    // Paused, both stand still.
    await request.patch('/api/countdown', { data: { paused: true } })
    const { content } = await shownContent(request)
    const paused = Math.ceil(content!.countdown!.pausedMs! / 1000)
    await expect.poll(() => secondsOn(right)).toBe(paused)
    await expect.poll(() => secondsOn(wrong)).toBe(paused)
  } finally {
    await right.close()
    await wrong.close()
  }
})

test('added to a presentation over its next slides, their words keep clear of it', async ({
  page,
  request,
}) => {
  await turnCountdown(request, true)
  const presentation = await request.post('/api/schedules', {
    data: { title: `E2E Countdown ${Date.now()}` },
  })
  const { id } = (await presentation.json()).data

  await page.goto(`/schedules/${id}`)
  await page.getByTestId('schedule-add-item').first().click()
  await page.getByTestId('add-schedule-item-countdown').click()
  const dialog = page.getByTestId('countdown-dialog')
  await dialog.getByRole('radio', { name: 'For some minutes' }).click()
  await dialog.getByTestId('countdown-minutes-field').fill('12')
  await dialog.getByTestId('countdown-title-field').fill('We start in')
  await dialog.getByRole('radio', { name: 'Over the next slides' }).click()
  await expect(dialog.getByTestId('countdown-preview')).toContainText('12:00')
  await page.getByTestId('countdown-dialog-save').click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByText('Countdown: 12 minutes')).toBeVisible()
  // The settings that move its slides on come up beside it.
  await page.getByTestId('automation-autoplay').click()
  await expect(page.getByTestId('automation-seconds')).toBeVisible()

  await request.post(`/api/schedules/${id}/items`, {
    data: {
      slideType: 'announcement',
      slideContent: `<p>${LONG_VERSE}</p>`,
    },
  })
  const run = await request.post(`/api/schedules/${id}/run`)
  expect((await run.json()).data).toMatchObject({ stepCount: 1 })
  await page.goto(`/screen/${screenId}`)
  await expect(timeOn(page)).toContainText('11:')
  await expect(page.getByTestId('countdown-overlay')).toContainText(
    'We start in',
  )

  // In each corner and in the middle, no word of the slide runs under it; nor
  // in a window of another shape than the screen's own.
  const windows = [page.viewportSize()!, { width: 900, height: 900 }]
  const places = ['bottom-right', 'top', 'left', 'center']
  for (const [size, place] of windows.flatMap((size) =>
    places.map((place) => [size, place] as const),
  )) {
    await page.setViewportSize(size)
    await request.patch('/api/countdown', {
      data: {
        config: countdownConfig({
          minutes: 12,
          display: 'over',
          size: 16,
          place,
        }),
      },
    })
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const overlay = document.querySelector(
              '[data-testid=countdown-overlay]',
            )!
            const plate = overlay.firstElementChild!.getBoundingClientRect()
            const words = document.createTreeWalker(
              document.body,
              NodeFilter.SHOW_TEXT,
            )
            const range = document.createRange()
            let seen = 0
            let under = 0
            while (words.nextNode()) {
              const { currentNode } = words
              if (overlay.contains(currentNode)) continue
              if (!/worry|giving|Christ|hearts/.test(currentNode.textContent!))
                continue
              range.selectNodeContents(currentNode)
              for (const line of range.getClientRects()) {
                seen++
                if (
                  line.right > plate.left + 1 &&
                  line.left < plate.right - 1 &&
                  line.bottom > plate.top + 1 &&
                  line.top < plate.bottom - 1
                )
                  under++
              }
            }
            return { seen: seen > 0, under }
          }),
        { message: `${place} in ${size.width}×${size.height}` },
      )
      .toEqual({ seen: true, under: 0 })
  }
})

/** Runs a presentation of a countdown over its next slides, then a song. */
async function runOverSong(
  request: APIRequestContext,
  change: Record<string, unknown> = {},
) {
  await turnCountdown(request, true)
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Countdown ${Date.now()}`,
      slides: [{ content: '<p>Mare este Domnul</p>', sortOrder: 1 }],
    },
  })
  const songId = (await song.json()).data.id as number
  const presentation = await request.post('/api/schedules', {
    data: { title: `E2E Countdown ${Date.now()}` },
  })
  const { id } = (await presentation.json()).data
  const config = countdownConfig({ display: 'over', size: 9, ...change })
  for (const data of [
    { media: { itemType: 'countdown', itemConfig: config } },
    { songId },
  ]) {
    const item = await request.post(`/api/schedules/${id}/items`, { data })
    expect(item.status(), await item.text()).toBe(201)
  }
  const run = await request.post(`/api/schedules/${id}/run`)
  expect(run.ok(), await run.text()).toBeTruthy()
}

test('it and the clock of the screen never cover each other, wherever it is put', async ({
  page,
  request,
}) => {
  await runOverSong(request, { place: 'bottom-right' })
  await page.goto(`/screen/${screenId}`)
  await expect(timeOn(page)).toBeVisible()

  const looks = [
    ...['bottom-right', 'top-right', 'top-left', 'bottom-left'].map(
      (place) => ({ display: 'over', size: 9, place }),
    ),
    // The largest there is, as wide as the screen.
    { display: 'slide', size: 60, place: 'top' },
  ]
  // As the projector is, and in a window of another shape.
  for (const size of [page.viewportSize()!, { width: 900, height: 900 }]) {
    await page.setViewportSize(size)
    for (const look of looks) {
      const config = countdownConfig(look)
      await request.patch('/api/countdown', { data: { config } })
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              const overlay = document.querySelector(
                '[data-testid=countdown-overlay]',
              )!
              const plate = overlay.firstElementChild!.getBoundingClientRect()
              const texts = document.createTreeWalker(
                document.body,
                NodeFilter.SHOW_TEXT,
              )
              const range = document.createRange()
              while (texts.nextNode()) {
                const { currentNode } = texts
                if (overlay.contains(currentNode)) continue
                if (!/^\d\d:\d\d$/.test(currentNode.textContent!.trim()))
                  continue
                range.selectNodeContents(currentNode)
                const clock = range.getBoundingClientRect()
                const aside = plate.left + plate.right - innerWidth
                return {
                  place: [
                    plate.top < innerHeight / 2 ? 'top' : 'bottom',
                    ...(Math.abs(aside) < 2
                      ? []
                      : [aside < 0 ? 'left' : 'right']),
                  ].join('-'),
                  covered:
                    plate.left < clock.right &&
                    plate.right > clock.left &&
                    plate.top < clock.bottom &&
                    plate.bottom > clock.top,
                }
              }
              return 'no clock'
            }),
          { message: `${look.place} in ${size.width}×${size.height}` },
        )
        .toEqual({ place: look.place, covered: false })
    }
  }
})

test('in the narrowest window beside a presentation, every button over the preview can be reached', async ({
  page,
  request,
}) => {
  // The longer of the two languages.
  await setAppLanguage(page, 'ro')
  await runOverSong(request)
  for (const width of [1024, 1100]) {
    await page.setViewportSize({ width, height: 768 })
    await page.goto('/present')
    const panel = page.getByTestId('control-room-panel')
    const bar = panel.getByTestId('countdown-bar')
    await expect(bar.getByRole('button')).toHaveCount(5)
    for (const button of [
      ...(await bar.getByRole('button').all()),
      panel.getByRole('button', { name: /^Ascunde/ }),
      panel.getByTestId('control-room-prev'),
      panel.getByTestId('control-room-next'),
    ]) {
      await expect(button).toBeInViewport({ ratio: 1 })
    }
    // The last ones in it, by a real click.
    await bar.getByTestId('countdown-change').click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('countdown-dialog')).toHaveCount(0)
  }
  await page.getByTestId('countdown-stop').click()
  await expect(page.getByTestId('countdown-bar')).toHaveCount(0)
})

test('the Control Room shows, pauses, moves, changes and stops it, without a presentation', async ({
  page,
  request,
}) => {
  await turnCountdown(request, true)
  await page.goto('/present')
  await page.getByTestId('control-room-countdown').click()
  const dialog = page.getByTestId('countdown-dialog')
  // It opens on a time; on its own it has no next slides to stay over.
  await expect(dialog.getByTestId('countdown-time-field')).toHaveValue('10:00')
  await expect(dialog.getByTestId('countdown-display')).toHaveCount(0)

  await test.step('the preview counts to a time ahead', async () => {
    const ahead = new Date(Date.now() + 30 * MINUTE)
    await dialog
      .getByTestId('countdown-time-field')
      .fill(ahead.toTimeString().slice(0, 5))
    await expect(dialog.getByTestId('countdown-preview')).toContainText(
      /(29:\d\d|30:00)$/,
    )
  })

  await test.step('a time just passed is warned about', async () => {
    const passed = new Date(Date.now() - 5 * MINUTE)
    await dialog
      .getByTestId('countdown-time-field')
      .fill(passed.toTimeString().slice(0, 5))
    await expect(dialog.getByText('has already passed today')).toBeVisible()
  })

  await dialog.getByRole('radio', { name: 'For some minutes' }).click()
  await dialog.getByTestId('countdown-minutes-field').fill('8')
  await page.getByTestId('countdown-dialog-save').click()
  await expect(dialog).toHaveCount(0)
  const time = page.getByTestId('countdown-bar-time')
  await expect(time).toHaveText(/^07:5\d$/)
  await expect(page.getByTestId('control-room-countdown')).toHaveCount(0)

  await test.step('paused, it stands; a minute more and less', async () => {
    await page.getByTestId('countdown-pause').click()
    await expect(page.getByText('Paused')).toBeVisible()
    const { content } = await shownContent(request)
    const { pausedMs } = content!.countdown!
    await page.getByTestId('countdown-plus').click()
    await expect(time).toHaveText(/^08:/)
    await page.getByTestId('countdown-minus').click()
    await expect(time).toHaveText(/^07:/)
    expect((await shownContent(request)).content!.countdown!.pausedMs).toBe(
      pausedMs,
    )
    await page.getByTestId('countdown-pause').click()
    await expect(page.getByText('Paused')).toHaveCount(0)
  })

  await test.step('other words keep its time', async () => {
    await page.getByTestId('countdown-change').click()
    await dialog.getByTestId('countdown-title-field').fill('Soon together')
    await page.getByTestId('countdown-dialog-save').click()
    await expect(page.getByTestId('countdown-overlay').first()).toContainText(
      'Soon together',
    )
    await expect(time).toHaveText(/^07:/)
  })

  await test.step('stopped, the screens are empty; the next one opens as it was set', async () => {
    await page.getByTestId('countdown-stop').click()
    await expect(page.getByTestId('countdown-bar')).toHaveCount(0)
    expect((await shownContent(request)).content).toBeNull()
    await page.getByTestId('control-room-countdown').click()
    await expect(dialog.getByTestId('countdown-minutes-field')).toHaveValue('8')
  })
})

test('a phone starts it from the Control Room’s menu', async ({
  page,
  request,
}) => {
  await turnCountdown(request, true)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/present')
  await page.getByTestId('control-room-actions-menu').click()
  await page.getByTestId('control-room-countdown').click()
  const dialog = page.getByTestId('countdown-dialog')
  await dialog.getByRole('radio', { name: 'For some minutes' }).click()
  await page.getByTestId('countdown-dialog-save').click()
  await expect(page.getByTestId('countdown-bar-time')).toHaveText(/^09:5\d$/)
  // Every one of its buttons is on the screen, and nothing scrolls sideways.
  await expect(page.getByTestId('countdown-pause')).toBeInViewport()
  await expect(page.getByTestId('countdown-stop')).toBeInViewport()
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390)
})

test('a presentation is set to start by itself on some days, from a time', async ({
  page,
  request,
}) => {
  const presentation = await request.post('/api/schedules', {
    // Its Automation settings show while one of them is on.
    data: {
      title: `E2E Countdown ${Date.now()}`,
      automation: { loop: true },
    },
  })
  const { id } = (await presentation.json()).data
  const startOnDays = async () =>
    (await (await request.get(`/api/schedules/${id}`)).json()).data.automation
      .startOnDays

  await page.goto(`/schedules/${id}`)
  const start = page.getByTestId('automation-start-on-days')
  await expect(start).not.toBeChecked()
  await start.click()
  await expect.poll(startOnDays).toEqual({ days: [0], from: '09:30' })
  // Two days one right after the other, and Sunday off.
  await page.getByTestId('automation-day-3').click()
  await page.getByTestId('automation-day-6').click()
  await page.getByTestId('automation-day-0').click()
  await page.getByTestId('automation-start-from').fill('1845')
  await expect.poll(startOnDays).toEqual({ days: [3, 6], from: '18:45' })
  await expect(page.getByText('Starts Wed, Sat from 18:45')).toBeVisible()

  await test.step('a day picked while another is being saved, or right before leaving, is kept', async () => {
    let saves = 0
    await page.route('**/api/schedules', async (route) => {
      if (route.request().method() === 'POST') {
        saves++
        await new Promise((resolve) => setTimeout(resolve, 800))
      }
      await route.continue()
    })
    await page.getByTestId('automation-day-1').click()
    await expect.poll(() => saves).toBe(1)
    await page.getByTestId('automation-day-2').click()
    await expect
      .poll(async () => (await startOnDays()).days.toSorted())
      .toEqual([1, 2, 3, 6])
    await page.getByTestId('automation-day-4').click()
    await page.getByRole('link', { name: 'Songs' }).first().click()
    await expect
      .poll(async () => (await startOnDays()).days.toSorted())
      .toEqual([1, 2, 3, 4, 6])
    await page.unroute('**/api/schedules')
    await page.goto(`/schedules/${id}`)
  })
  await start.click()
  await expect.poll(startOnDays).toBeNull()
})
