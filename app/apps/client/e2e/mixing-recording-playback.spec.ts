import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  AI_MIXING_RECORDINGS,
  makeAiMixingRecording,
  removeAiMixingRecordings,
  tone,
} from './helpers/ai-mixing-recordings'
import { setAppLanguage } from './helpers/app-language'
import { createUser, loginToken } from './helpers/mixing-user'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'
import { soundIsRead } from './helpers/recording-sound'

/**
 * The recording that plays (CH-430): it stands out in the list and has its own
 * section in the side menu, on every page, with play or pause and its name to
 * open it; it stops by itself at its end, and starting another one stops it.
 * Its timeline zooms (Ctrl or Cmd with the wheel or + - 0, two fingers) and
 * scrolls sideways under the tracks' names, following the playhead until the
 * person scrolls away. A section dragged over the tracks or the band above the
 * times repeats, until its repeat is off or it is cleared.
 */

test.describe.configure({ mode: 'serial' })

const RATE = 48_000
const LONG_MS = 600_000
const LONG = 'playback-long'
const SHORT = 'playback-short'
const OTHER = 'playback-other'
const MANY = 'playback-many'

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data
}

interface Playback {
  recordingId: string
  status: string
  positionMs: number
  loop: { startMs: number; endMs: number } | null
}

const playback = async (request: APIRequestContext) =>
  (await tool<{ playback: Playback | null }>(request, 'playback_status'))
    .playback

/** What waits to be put back on the console, by who changed it. */
const pending = async (request: APIRequestContext) =>
  (
    await tool<{ pending: { label: string }[] }>(request, 'usb_routing_pending')
  ).pending.map((p) => p.label)

async function forget(request: APIRequestContext) {
  await request.post('/api/mixing/tools/playback_stop', { data: {} })
  const { recordings } = await tool<{ recordings: { id: string }[] }>(
    request,
    'recording_list',
  )
  for (const { id } of recordings.filter((r) => r.id.startsWith('playback-'))) {
    await tool(request, 'recording_delete', { recordingId: id })
  }
  removeAiMixingRecordings()
}

test.beforeAll(async ({ request }) => {
  test.setTimeout(120_000)
  await connectFreshPracticeMixer(request)
  await forget(request)
  const kick = { index: 1, name: 'Kick', channel: 1, data: tone(60, 6) }
  const vocal = { index: 2, name: 'Lead Vox', channel: 13, data: tone(440, 6) }
  makeAiMixingRecording(AI_MIXING_RECORDINGS, {
    id: LONG,
    name: 'Evening service',
    createdAt: '2026-10-18T16:00:00.000Z',
    tracks: [{ ...kick, silence: (RATE * 3 * LONG_MS) / 1000 }, vocal],
    manifest: { durationMs: LONG_MS },
  })
  makeAiMixingRecording(AI_MIXING_RECORDINGS, {
    id: SHORT,
    name: 'Short take',
    createdAt: '2026-10-17T16:00:00.000Z',
    tracks: [kick, vocal],
  })
  makeAiMixingRecording(AI_MIXING_RECORDINGS, {
    id: OTHER,
    name: 'Other take',
    createdAt: '2026-10-16T16:00:00.000Z',
    tracks: [{ ...vocal, channel: 14 }],
  })
  makeAiMixingRecording(AI_MIXING_RECORDINGS, {
    id: MANY,
    name: 'Whole band',
    createdAt: '2026-10-15T16:00:00.000Z',
    tracks: Array.from({ length: 24 }, (_, i) => ({
      index: i + 1,
      name: `Track ${i + 1}`,
      channel: i + 1,
      data: tone(100 + i * 20, 1),
    })),
  })
  await tool(request, 'recording_import_ai_mixing', { ids: 'all' })
  await expect
    .poll(
      async () =>
        (await tool<{ aiMixingImport: unknown }>(request, 'recording_list'))
          .aiMixingImport,
      { timeout: 60_000 },
    )
    .toBeNull()
})

test.beforeEach(({ request }) =>
  request.post('/api/mixing/tools/playback_stop', { data: {} }),
)

test.afterAll(async ({ request }) => {
  await forget(request)
  await resetPracticeMixer(request)
})

const row = (page: Page, id: string) =>
  page.getByTestId(`mixing-recordings-row-${id}`)
const section = (page: Page) => page.getByTestId('sidebar-recording')
const toggle = (page: Page) => page.getByTestId('sidebar-recording-play-pause')

async function openRecording(page: Page, id: string) {
  await setAppLanguage(page, 'en')
  await page.goto(`/mixing/?view=recordings&recording=${id}`)
  await expect(page.getByTestId('mixing-recordings-player')).toBeVisible()
}

test('the side menu plays and pauses it from any page, and its name opens it, marked in the list', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await setAppLanguage(page, 'en')
  // No backend answers here, which the menu says in a wider row once it
  // notices, at any moment: left out, as the menu's width is measured.
  await page.route('**/api/backend/status', async (route) => {
    const response = await route.fetch()
    const { data } = await response.json()
    data.sync.unreachableSince = null
    data.relay.unreachableSince = null
    await route.fulfill({ response, json: { data } })
  })
  await page.goto('/songs')
  await expect(page.getByTestId('sidebar-link-songs')).toBeVisible()
  await expect(section(page)).toHaveCount(0)
  const songs = page.getByTestId('sidebar-link-songs')
  const width = (await songs.boundingBox())!.width

  // Started elsewhere: this page hears of it by itself.
  await tool(request, 'playback_start', { recordingId: LONG })
  await expect(section(page)).toHaveAttribute('data-state', 'playing')
  expect((await songs.boundingBox())!.width, 'the menu grew').toBe(width)
  await expect(section(page)).toContainText('Evening service')
  await expect(toggle(page)).toHaveAccessibleName(
    'Pause the recording: Evening service',
  )
  await toggle(page).click()
  await expect(section(page)).toHaveAttribute('data-state', 'paused')
  expect((await playback(request))?.status).toBe('paused')

  // Narrow, the button alone stays, inside the menu.
  await page.getByTestId('sidebar-collapse-toggle').click()
  await expect(page.getByTestId('sidebar-recording-open')).toBeHidden()
  await toggle(page).click()
  await expect(section(page)).toHaveAttribute('data-state', 'playing')
  await page.getByTestId('sidebar-collapse-toggle').click()

  await page.getByTestId('sidebar-recording-open').click()
  await expect(page.getByTestId('mixing-recordings-player')).toContainText(
    'Evening service',
  )
  await expect(row(page, LONG)).toHaveAttribute('data-playback', 'playing')
  await expect(row(page, LONG)).toContainText('Playing')
  await expect(row(page, SHORT)).not.toHaveAttribute('data-playback')
  await toggle(page).click()
  await expect(row(page, LONG)).toHaveAttribute('data-playback', 'paused')
  await expect(row(page, LONG)).toContainText('Paused')

  await page.getByTestId('sidebar-recording-stop').click()
  await expect(section(page)).toHaveCount(0)
  await expect(row(page, LONG)).not.toHaveAttribute('data-playback')
  expect(await playback(request)).toBeNull()
})

/** A phone the list alone nearly fills, so the player under it starts out of sight. */
const SMALL_PHONE = { width: 360, height: 640 }

/** The player is on the screen from its top to its bottom, under neither of the phone's bars. */
const playerIsWhole = (page: Page) =>
  page.getByTestId('mixing-recordings-player').evaluate((player) => {
    const { left, top, width, height } = player.getBoundingClientRect()
    return [top + 2, top + height / 2, top + height - 2].every((y) =>
      player.contains(document.elementFromPoint(left + width / 2, y)),
    )
  })

const scrollPageTo = (page: Page, top: number) =>
  page
    .getByTestId('mixing-recordings')
    .evaluate(
      (all, to) => all.closest('[data-page-scroll]')!.scrollTo(0, to),
      top,
    )

test('on a phone it is in the menu, and opening it closes the menu', async ({
  page,
  request,
}) => {
  await page.setViewportSize(SMALL_PHONE)
  await tool(request, 'playback_start', { recordingId: LONG })
  await setAppLanguage(page, 'en')
  await page.goto('/songs')
  await page.getByTestId('phone-menu-button').click()
  // Once the menu has slid in.
  await expect(async () => {
    const box = (await section(page).boundingBox())!
    const button = (await toggle(page).boundingBox())!
    expect(box.x).toBe(0)
    expect(button.x + button.width).toBeLessThanOrEqual(box.x + box.width)
  }).toPass()
  await page.getByTestId('sidebar-recording-open').click()
  await expect(section(page)).not.toBeInViewport()
  await expect.poll(() => playerIsWhole(page)).toBe(true)

  // Open already, but scrolled off: the list stands above it on a phone.
  await scrollPageTo(page, 0)
  await expect.poll(() => playerIsWhole(page)).toBe(false)
  await page.getByTestId('phone-menu-button').click()
  await page.getByTestId('sidebar-recording-open').click()
  await expect(section(page)).not.toBeInViewport()
  await expect.poll(() => playerIsWhole(page)).toBe(true)
})

test('at its end it stops by itself, everywhere, back at the start', async ({
  page,
  context,
  request,
}) => {
  const elsewhere = await context.newPage()
  await elsewhere.goto('/songs')
  await openRecording(page, SHORT)
  // Near its end, from the ruler: the position it would go back to on Stop.
  await tool(request, 'playback_start', { recordingId: SHORT, startMs: 3500 })
  await expect(row(page, SHORT)).toHaveAttribute('data-playback', 'playing')
  await expect(section(elsewhere)).toHaveAttribute('data-state', 'playing')
  expect(await pending(request)).toHaveLength(1)

  await expect.poll(() => playback(request), { timeout: 15_000 }).toBeNull()
  expect(await pending(request)).toEqual([])
  await expect(row(page, SHORT)).not.toHaveAttribute('data-playback')
  await expect(section(page)).toHaveCount(0)
  await expect(section(elsewhere)).toHaveCount(0)
  await expect(page.getByTestId('mixing-recordings-stop')).toBeDisabled()
  await expect(page.getByTestId('mixing-recordings-position')).toHaveText(
    '0:00.0',
  )
  // Play starts it over.
  await page.getByTestId('mixing-recordings-play').click()
  await expect
    .poll(async () => (await playback(request))?.status)
    .toBe('playing')
  expect((await playback(request))!.positionMs).toBeLessThan(3000)
})

test('starting another one stops the first, playing, paused or in its last second', async ({
  page,
  request,
}) => {
  await openRecording(page, OTHER)
  for (const before of ['playing', 'paused', 'ending'] as const) {
    await tool(request, 'playback_start', {
      recordingId: SHORT,
      startMs: before === 'ending' ? 5500 : 0,
    })
    if (before === 'paused') {
      await tool(request, 'playback_update', { paused: true })
      await expect(row(page, SHORT)).toHaveAttribute('data-playback', 'paused')
    }
    await page.getByTestId('mixing-recordings-play').click()
    await expect
      .poll(async () => (await playback(request))?.recordingId, before)
      .toBe(OTHER)
    await expect(row(page, OTHER)).toHaveAttribute('data-playback', 'playing')
    await expect(row(page, SHORT)).not.toHaveAttribute('data-playback')
    // Only the new one's channels wait to be put back.
    expect(await pending(request)).toEqual(['Playing "Other take"'])
    await tool(request, 'playback_stop')
    expect(await pending(request)).toEqual([])
  }

  // Two devices at once: one after the other, the last one plays.
  await Promise.all(
    [SHORT, OTHER].map((recordingId) =>
      tool(request, 'playback_start', { recordingId }),
    ),
  )
  expect(await pending(request)).toHaveLength(1)
  await tool(request, 'playback_stop')
  expect(await pending(request)).toEqual([])
})

const timeline = (page: Page) => page.getByTestId('mixing-recordings-timeline')
const ruler = (page: Page) => page.getByTestId('mixing-recordings-ruler')
const lane = (page: Page) => page.getByTestId('mixing-recordings-lane-1')

async function zoomAllIn(page: Page) {
  const zoomIn = page.getByTestId('mixing-recordings-zoom-in')
  await expect(async () => {
    if (await zoomIn.isEnabled()) await zoomIn.click()
    await expect(zoomIn).toBeDisabled({ timeout: 100 })
  }).toPass()
}

/** The moment of the recording under a place on the screen. */
async function momentAt(page: Page, x: number) {
  const box = (await ruler(page).boundingBox())!
  return ((x - box.x) / box.width) * LONG_MS
}
const zoomedWidth = async (page: Page) =>
  (await ruler(page).boundingBox())!.width
const pageZoomLeft = (page: Page) =>
  page.evaluate(() => {
    const seen = window as unknown as { left: number }
    seen.left = 0
    window.addEventListener('wheel', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.defaultPrevented) seen.left++
    })
    window.addEventListener('keydown', (e) => {
      if ('+=-0'.includes(e.key) && !e.defaultPrevented) seen.left++
    })
  })
/** How many zooms were left to the browser. */
const leftToBrowser = (page: Page) =>
  page.evaluate(() => (window as unknown as { left: number }).left)

test('Ctrl or Cmd with the wheel zooms around the pointer, and + - 0 zoom, only over the player', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await pageZoomLeft(page)
  const fit = await zoomedWidth(page)
  const box = (await timeline(page).boundingBox())!
  const x = box.x + box.width * 0.7
  await page.mouse.move(x, box.y + 90)

  for (const key of ['Control', 'Meta']) {
    const before = await zoomedWidth(page)
    const moment = await momentAt(page, x)
    await page.keyboard.down(key)
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -60)
    await page.keyboard.up(key)
    await expect.poll(() => zoomedWidth(page)).toBeGreaterThan(before * 1.8)
    // The moment under the pointer stays there, to a pixel or two.
    const perPx = LONG_MS / (await zoomedWidth(page))
    expect(Math.abs((await momentAt(page, x)) - moment)).toBeLessThan(
      3 * perPx + (LONG_MS / before) * 0.5,
    )
  }
  const wheeled = await zoomedWidth(page)
  await page.keyboard.press('Control+-')
  await expect.poll(() => zoomedWidth(page)).toBeCloseTo(wheeled / 2, -1)
  await page.keyboard.press('Meta+=')
  await expect.poll(() => zoomedWidth(page)).toBeCloseTo(wheeled, -1)
  await page.keyboard.press('Control+0')
  await expect.poll(() => zoomedWidth(page)).toBeCloseTo(fit, 0)
  expect(await leftToBrowser(page)).toBe(0)

  // Over the list, they are the browser's.
  await row(page, SHORT).hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -60)
  await page.keyboard.up('Control')
  await page.keyboard.press('Control+0')
  await expect.poll(() => leftToBrowser(page)).toBe(2)
  expect(await zoomedWidth(page)).toBeCloseTo(fit, 0)
})

test('zoomed in it scrolls sideways under the names, and follows the playhead until scrolled away', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await zoomAllIn(page)
  const nameX = (await lane(page).boundingBox())!.x
  const back = page.getByTestId('mixing-recordings-to-playhead')
  const playhead = page.getByTestId('mixing-recordings-playhead')

  // To its end with the wheel: the names stay, the page doesn't move, the last moment shows.
  await timeline(page).hover()
  await page.mouse.wheel(20_000, 0)
  await expect
    .poll(() =>
      timeline(page).evaluate(
        (e) => e.scrollWidth - e.clientWidth - e.scrollLeft,
      ),
    )
    .toBeLessThan(2)
  expect((await lane(page).boundingBox())!.x).toBe(nameX)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBe(0)
  await expect(ruler(page).getByText('9:50', { exact: true })).toBeInViewport()
  await expect(playhead).not.toBeInViewport()

  // Playing elsewhere in time leaves the view where the person put it; one tap goes back.
  await tool(request, 'playback_start', { recordingId: LONG })
  await expect(row(page, LONG)).toHaveAttribute('data-playback', 'playing')
  await expect(playhead).not.toBeInViewport()
  await back.click()
  await expect(back).toHaveCount(0)
  await expect(playhead).toBeInViewport()

  // Following: it turns with the playhead, wherever it goes.
  await tool(request, 'playback_update', { seekMs: 400_000 })
  await expect
    .poll(() => timeline(page).evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(1000)
  await expect(playhead).toBeInViewport()
  await expect(back).toHaveCount(0)
})

/** How often the position went back over `ms`, and the furthest it was. */
async function roundsIn(request: APIRequestContext, ms: number) {
  const until = Date.now() + ms
  let rounds = 0
  let last = 0
  let furthest = 0
  while (Date.now() < until) {
    const { positionMs } = (await playback(request))!
    if (positionMs < last) rounds++
    last = positionMs
    furthest = Math.max(furthest, positionMs)
  }
  return { rounds, furthest }
}

test('a section dragged over the tracks repeats; its ends move while it plays; cleared, playback goes on', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await zoomAllIn(page)
  const repeat = page.getByTestId('mixing-recordings-loop')
  const times = page.getByTestId('mixing-recordings-section')
  const shade = page.getByTestId('mixing-recordings-section-shade')
  const lanes = (await page
    .getByTestId('mixing-recordings-lanes')
    .boundingBox())!
  const drag = async (from: number, to: number, y: number) => {
    await page.mouse.move(from, y)
    await page.mouse.down()
    await page.mouse.move(to, y, { steps: 5 })
    await page.mouse.up()
  }

  // A click jumps, and selects nothing.
  const y = lanes.y + 20
  await page.mouse.click(lanes.x + 300, y)
  await expect(times).toHaveCount(0)
  const position = page.getByTestId('mixing-recordings-position')
  await expect(position).not.toHaveText('0:00.0')
  const clicked = await position.textContent()
  // A drag selects, to the left too, and doesn't jump.
  await drag(lanes.x + 220, lanes.x + 200, y)
  await expect(times).toBeVisible()
  await expect(repeat).toHaveAttribute('aria-pressed', 'true')
  await expect(position).toHaveText(clicked!)

  // Play starts in it, though the playhead was past it, and goes round.
  await page.getByTestId('mixing-recordings-play').click()
  await expect.poll(async () => (await playback(request))?.loop).toBeTruthy()
  const { startMs, endMs } = (await playback(request))!.loop!
  expect(endMs - startMs).toBeGreaterThan(1000)
  expect(endMs - startMs).toBeLessThan(4000)
  const first = await roundsIn(request, 3 * (endMs - startMs))
  expect(first.rounds).toBeGreaterThanOrEqual(2)
  expect(first.furthest).toBeLessThanOrEqual(endMs + 250)

  // Its end moves while it plays: over the tracks, then on the band; its start stays.
  const right = async () => {
    const box = (await shade.boundingBox())!
    return box.x + box.width
  }
  await drag(await right(), (await right()) + 30, y)
  await expect
    .poll(async () => (await playback(request))!.loop!.endMs)
    .toBeGreaterThan(endMs + 1500)
  const band = (await page
    .getByTestId('mixing-recordings-loop-band')
    .boundingBox())!
  await drag(await right(), (await right()) - 30, band.y + band.height / 2)
  await expect
    .poll(async () => (await playback(request))!.loop!.endMs)
    .toBeLessThan(endMs + 500)
  expect((await playback(request))!.loop!.startMs).toBe(startMs)
  expect((await playback(request))!.status).toBe('playing')

  // Repeat off: it stays in view, and playback goes on past it. On again, it goes back in.
  await repeat.click()
  await expect(repeat).toHaveAttribute('aria-pressed', 'false')
  await expect
    .poll(async () => (await playback(request))!.positionMs)
    .toBeGreaterThan(endMs + 700)
  await expect(shade).toBeVisible()
  await repeat.click()
  await expect
    .poll(async () => (await playback(request))!.positionMs)
    .toBeLessThan(endMs + 250)

  // Cleared: nothing is left of it, and playback goes on.
  await page.getByTestId('mixing-recordings-section-clear').click()
  await expect(shade).toHaveCount(0)
  await expect
    .poll(async () => (await playback(request))!.positionMs)
    .toBeGreaterThan(endMs + 700)
  expect((await playback(request))!.loop).toBeNull()

  // Another recording starts without the first one's section, and ends.
  await drag(lanes.x + 220, lanes.x + 200, y)
  await expect.poll(async () => (await playback(request))!.loop).toBeTruthy()
  await row(page, SHORT).click()
  await expect(times).toHaveCount(0)
  await page.getByTestId('mixing-recordings-play').click()
  await expect
    .poll(async () => (await playback(request))?.recordingId)
    .toBe(SHORT)
  expect((await playback(request))!.loop).toBeNull()
  await expect.poll(() => playback(request), { timeout: 15_000 }).toBeNull()
})

test('two fingers zoom it on a phone, and one scrolls it sideways', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await context.newPage()
  await openRecording(page, LONG)
  await timeline(page).scrollIntoViewIfNeeded()
  const fit = await zoomedWidth(page)
  const nameX = (await lane(page).boundingBox())!.x
  const box = (await timeline(page).boundingBox())!
  const y = box.y + 100
  const x = box.x + 250
  const cdp = await context.newCDPSession(page)
  const touch = (type: string, points: number[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: type as 'touchStart',
      touchPoints: points.map((px, id) => ({ x: px, y, id })),
    })
  // A finger selects on the band, and moves the section's end there.
  const band = (await page
    .getByTestId('mixing-recordings-loop-band')
    .boundingBox())!
  const slide = async (from: number, to: number) => {
    const on = { y: band.y + band.height / 2, id: 0 }
    const send = (type: string, at?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type: type as 'touchStart',
        touchPoints: at === undefined ? [] : [{ x: at, ...on }],
      })
    await send('touchStart', from)
    for (let i = 1; i <= 5; i++)
      await send('touchMove', from + ((to - from) * i) / 5)
    await send('touchEnd')
  }
  const shade = page.getByTestId('mixing-recordings-section-shade')
  await slide(x - 40, x)
  await expect(shade).toBeVisible()
  const selected = (await shade.boundingBox())!
  // Taken well outside the end: a finger isn't exact.
  await slide(selected.x + selected.width + 20, x + 50)
  await expect
    .poll(async () => (await shade.boundingBox())!.width)
    .toBeGreaterThan(selected.width + 40)
  expect((await shade.boundingBox())!.x).toBeCloseTo(selected.x, 0)
  await page.getByTestId('mixing-recordings-section-clear').click()
  await expect(shade).toHaveCount(0)

  await touch('touchStart', [x - 20, x + 20])
  for (let d = 24; d <= 80; d += 4) await touch('touchMove', [x - d, x + d])
  await touch('touchEnd', [])
  await expect.poll(() => zoomedWidth(page)).toBeGreaterThan(fit * 3)

  const before = await timeline(page).evaluate((e) => e.scrollLeft)
  await touch('touchStart', [x + 60])
  for (let d = 0; d <= 120; d += 10) await touch('touchMove', [x + 60 - d])
  await touch('touchEnd', [])
  await expect
    .poll(() => timeline(page).evaluate((e) => e.scrollLeft))
    .toBeGreaterThan(before + 50)
  expect((await lane(page).boundingBox())!.x).toBe(nameX)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0)
  await context.close()
})

interface Note {
  id: string
  text: string
  track: number | null
  atMs: number
}
/** The long recording's notes, in time order. */
const notesOf = async (request: APIRequestContext) =>
  (
    await tool<{ recordings: { id: string; notes: Note[] }[] }>(
      request,
      'recording_list',
    )
  ).recordings
    .find(({ id }) => id === LONG)!
    .notes.sort((a, b) => a.atMs - b.atMs)

async function dropNotes(request: APIRequestContext) {
  for (const { id: noteId } of await notesOf(request))
    await tool(request, 'recording_note_delete', { recordingId: LONG, noteId })
}

const noteMenu = (page: Page) => page.getByTestId('mixing-recordings-note-menu')
const menuRow = (page: Page, name: 'note' | 'track-note' | 'marker') =>
  page.getByTestId(`mixing-recordings-note-menu-${name}`)
const noteHere = (page: Page) => page.getByTestId('mixing-recordings-note-here')
/** A pixel or two of the timeline, in ms. */
const NEAR_MS = 3000

test('a right-click on the timeline adds a note or a marker at that moment, and Add a marker one at the playhead', async ({
  page,
  request,
}) => {
  await dropNotes(request)
  await openRecording(page, LONG)
  const wave = page.getByTestId('mixing-recordings-waveform-1')
  const box = (await wave.boundingBox())!
  const y = box.y + box.height / 2
  const position = page.getByTestId('mixing-recordings-position')
  const dots = ruler(page).getByRole('button')

  // About the track, typed right there; the playhead stays where it was.
  const first = box.x + box.width * 0.25
  await page.mouse.click(first, y, { button: 'right' })
  await expect(noteMenu(page)).toBeVisible()
  await menuRow(page, 'track-note').click()
  await expect(noteHere(page)).toBeFocused()
  await page.keyboard.type('Rings here')
  await page.keyboard.press('Enter')
  await expect(noteHere(page)).toHaveCount(0)
  await expect(dots).toHaveCount(1)
  await expect(position).toHaveText('0:00.0')

  // About every track, kept by a press elsewhere; Escape keeps nothing.
  const second = box.x + box.width * 0.5
  await page.mouse.click(second, y, { button: 'right' })
  await menuRow(page, 'note').click()
  await page.keyboard.type('Dropped')
  await page.keyboard.press('Escape')
  await expect(noteHere(page)).toHaveCount(0)
  await page.mouse.click(second, y, { button: 'right' })
  await menuRow(page, 'note').click()
  await page.keyboard.type('Sermon starts')
  await position.click()
  await expect(noteHere(page)).toHaveCount(0)
  await expect(dots).toHaveCount(2)

  // A marker, from the ruler too, needs no words.
  const head = (await ruler(page).boundingBox())!
  const third = box.x + box.width * 0.75
  await page.mouse.click(third, head.y + 5, { button: 'right' })
  await expect(menuRow(page, 'track-note')).toHaveCount(0)
  await menuRow(page, 'marker').click()
  await expect(dots).toHaveCount(3)
  await expect(position).toHaveText('0:00.0')

  // The button's goes at the playhead, with the next free name.
  await page.mouse.click(box.x + box.width * 0.9, y)
  await expect(position).not.toHaveText('0:00.0')
  await page.getByTestId('mixing-recordings-marker').click()
  await expect(dots).toHaveCount(4)
  await expect(dots.last()).toHaveAccessibleName(/Marker 2/)

  const notes = await notesOf(request)
  expect(notes.map(({ text, track }) => [text, track])).toEqual([
    ['Rings here', 1],
    ['Sermon starts', null],
    ['Marker 1', null],
    ['Marker 2', null],
  ])
  for (const [i, part] of [0.25, 0.5, 0.75, 0.9].entries()) {
    expect(Math.abs(notes[i]!.atMs - part * LONG_MS)).toBeLessThan(NEAR_MS)
  }
  await dropNotes(request)
})

/** Adds a note to the long recording. */
const addNote = (
  request: APIRequestContext,
  text: string,
  atMs: number | null,
  track?: number,
) =>
  tool(request, 'recording_note_add', {
    recordingId: LONG,
    text,
    atMs,
    track,
    by: 'user',
  })

test('a note is a dot on the timeline: pointed at it says the note, pressed it changes or deletes it', async ({
  page,
  request,
}) => {
  await dropNotes(request)
  await addNote(request, 'Bring the choir up next time', null)
  await addNote(request, 'Rings here', LONG_MS * 0.25, 1)
  // A second apart: one dot at this size.
  await addNote(request, 'Sermon starts', LONG_MS * 0.6)
  await addNote(request, 'Mic swapped', LONG_MS * 0.6 + 1000, 2)
  await page.setViewportSize({ width: 1440, height: 900 })
  await soundIsRead(request, LONG)
  await openRecording(page, LONG)
  const player = page.getByTestId('mixing-recordings-player')
  const tooltip = page.getByRole('tooltip')
  const notes = page.getByTestId('mixing-recordings-notes')
  const position = page.getByTestId('mixing-recordings-position')
  const dots = ruler(page).getByRole('button')
  const lane = (n: number) =>
    page.getByTestId(`mixing-recordings-waveform-${n}`).getByRole('button')

  await test.step('nothing of them is written under the timeline, which takes the room', async () => {
    await expect(dots).toHaveCount(2)
    for (const text of ['Bring the choir', 'Rings here', 'Sermon starts']) {
      await expect(player.getByText(text)).toHaveCount(0)
    }
    const all = (await player.boundingBox())!
    const lanes = (await timeline(page).boundingBox())!
    expect(all.y + all.height - (lanes.y + lanes.height)).toBeLessThan(4)
  })

  await test.step('pointed at, a dot says its note, or each of those that share it', async () => {
    await lane(1).hover()
    await expect(tooltip).toContainText('Rings here')
    await expect(tooltip).toContainText('2:30 · 1 · Kick')
    await dots.nth(1).hover()
    await expect(tooltip).toContainText('Sermon starts')
    await expect(tooltip).toContainText('Mic swapped')
    // About the whole recording: beside the number of tracks.
    await player.getByRole('button', { name: /Bring the choir/ }).hover()
    await expect(tooltip).toContainText('Whole take')
  })

  await test.step('pressed, it opens: the playhead stays until its time is pressed', async () => {
    await lane(1).click()
    await expect(notes).toContainText('Rings here')
    await expect(tooltip).toHaveCount(0)
    await expect(position).toHaveText('0:00.0')
    await notes.getByRole('button', { name: 'Go to 2:30' }).click()
    await expect(position).toHaveText('2:30.0')
    await lane(1).click()
    await expect(notes).toHaveCount(0)
  })

  await test.step('changed: Escape leaves it as it was, a press elsewhere keeps it', async () => {
    await lane(1).focus()
    await page.keyboard.press('Enter')
    const field = notes.getByRole('textbox', { name: 'Edit note' })
    await notes.getByRole('button', { name: 'Edit note' }).click()
    await expect(field).toBeFocused()
    await field.fill('Not this')
    await page.keyboard.press('Escape')
    await expect(field).toHaveCount(0)
    await expect(notes).toContainText('Rings here')
    await page.keyboard.press('Escape')
    await expect(notes).toHaveCount(0)
    await expect(lane(1)).toBeFocused()

    await lane(1).click()
    await notes.getByRole('button', { name: 'Edit note' }).click()
    await field.fill('Rings at 2 kHz')
    await page.getByTestId('mixing-recordings-row-' + LONG).hover()
    await page.mouse.down()
    await page.mouse.up()
    await expect(notes).toHaveCount(0)
    await expect
      .poll(async () => (await notesOf(request)).map(({ text }) => text))
      .toContain('Rings at 2 kHz')
    expect((await notesOf(request)).map(({ text }) => text)).not.toContain(
      'Not this',
    )
  })

  await test.step('while one is being changed, a press on another one of the dot is not lost', async () => {
    await dots.nth(1).click()
    const [first, second] = ['Sermon starts', 'Mic swapped'].map((text) =>
      notes.getByRole('listitem').filter({ hasText: text }),
    )
    await first!.getByRole('button', { name: 'Edit note' }).click()
    await page.keyboard.press('End')
    await page.keyboard.type(' now')
    await second!.getByRole('button', { name: 'Edit note' }).click()
    await expect(notes.getByRole('textbox')).toHaveValue('Mic swapped')
    await expect(notes).toContainText('Sermon starts now')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(notes).toHaveCount(0)
  })

  await test.step('deleted one by one; the last one takes the dot with it', async () => {
    await dots.nth(1).click()
    await expect(notes.getByRole('listitem')).toHaveCount(2)
    await notes.getByRole('button', { name: 'Delete note' }).first().click()
    await expect(notes.getByRole('listitem')).toHaveCount(1)
    await expect(notes).toContainText('Mic swapped')
    await notes.getByRole('button', { name: 'Delete note' }).click()
    await expect(notes).toHaveCount(0)
    await expect(dots).toHaveCount(1)
  })

  await test.step('zoomed in, notes close together have a dot each', async () => {
    await addNote(request, 'First', 2000)
    await addNote(request, 'Second', 3500)
    await expect(dots).toHaveCount(2)
    await zoomAllIn(page)
    await expect(dots).toHaveCount(3)
  })
  await dropNotes(request)
})

test('notes put past the end of a recording can each be reached', async ({
  page,
  request,
}) => {
  const texts = ['Late A', 'Late B', 'Late C']
  // Whole band lasts a second.
  for (const [i, text] of texts.entries()) {
    await tool(request, 'recording_note_add', {
      recordingId: MANY,
      text,
      atMs: 5000 * (i + 1),
      by: 'user',
    })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, MANY)
  const notes = page.getByTestId('mixing-recordings-notes')
  const dots = ruler(page).getByRole('button')
  await expect(dots.first()).toBeVisible()
  const reached = new Set<string>()
  for (const dot of await dots.all()) {
    // Pressed where it stands, as a mouse does: what lies over it gets the press.
    const { x, y, width, height } = (await dot.boundingBox())!
    await page.mouse.click(x + width / 2, y + height / 2)
    await expect(notes).toBeVisible()
    const said = await notes.innerText()
    for (const text of texts) if (said.includes(text)) reached.add(text)
    await page.keyboard.press('Escape')
    await expect(notes).toHaveCount(0)
  }
  expect([...reached].sort()).toEqual(texts)
})

test('while one note of a dot is changed, a press on another one is not lost', async ({
  page,
  request,
}) => {
  await dropNotes(request)
  for (const [i, text] of ['One', 'Two', 'Three'].entries()) {
    await addNote(request, text, LONG_MS / 2 + i * 500)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await ruler(page).getByRole('button').click()
  const notes = page.getByTestId('mixing-recordings-notes')
  const note = (text: string) =>
    notes.getByRole('listitem').filter({ hasText: text })
  const field = notes.getByRole('textbox', { name: 'Edit note' })
  const texts = async () => (await notesOf(request)).map(({ text }) => text)

  await note('One').getByRole('button', { name: 'Edit note' }).click()
  await field.fill('One, changed')
  await note('Two').getByRole('button', { name: 'Edit note' }).click()
  await expect(field).toHaveValue('Two')
  await expect.poll(texts).toContain('One, changed')
  await field.fill('Two, changed')
  await note('Three').getByRole('button', { name: 'Delete note' }).click()
  await expect.poll(texts).toEqual(['One, changed', 'Two, changed'])
  await dropNotes(request)
})

test('on a phone a tap on a dot opens its note, inside the screen, and two close ones can both be tapped', async ({
  browser,
  baseURL,
  request,
}) => {
  await dropNotes(request)
  await addNote(request, 'First', LONG_MS * 0.4)
  await addNote(request, 'Second', LONG_MS * 0.4 + LONG_MS * 0.12)
  // Past the end, as an agent may put it: one dot, at the end.
  await addNote(request, 'At the end', LONG_MS + 5000)
  await addNote(request, 'After it', LONG_MS * 2)
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const phone = await context.newPage()
  await openRecording(phone, LONG)
  const notes = phone.getByTestId('mixing-recordings-notes')
  const dots = ruler(phone).getByRole('button')
  await expect(dots).toHaveCount(3)
  for (const [i, text] of ['First', 'Second', 'After it'].entries()) {
    await dots.nth(i).tap()
    await expect(notes).toContainText(text)
    const box = (await notes.boundingBox())!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(390)
    expect(box.y + box.height).toBeLessThanOrEqual(844)
  }
  await context.close()
  await dropNotes(request)
})

test('from the keyboard the menu is about the playhead, and on a phone a long press opens it', async ({
  browser,
  baseURL,
  page,
  request,
}) => {
  await dropNotes(request)
  await openRecording(page, LONG)
  await ruler(page).focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+F10')
  await expect(noteMenu(page)).toBeVisible()
  await expect(menuRow(page, 'note')).toHaveText('Add a note at 0:05')
  await page.keyboard.press('Escape')
  await expect(noteMenu(page)).toHaveCount(0)

  const context = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const phone = await context.newPage()
  await openRecording(phone, LONG)
  const wave = phone.getByTestId('mixing-recordings-waveform-1')
  await wave.scrollIntoViewIfNeeded()
  const box = (await wave.boundingBox())!
  const x = box.x + box.width / 2
  const cdp = await context.newCDPSession(phone)
  const touch = (
    type: 'touchStart' | 'touchEnd',
    at: { x: number; y: number }[],
  ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at })
  await touch('touchStart', [{ x, y: box.y + box.height / 2 }])
  await expect(noteMenu(phone)).toBeVisible()
  await touch('touchEnd', [])
  await menuRow(phone, 'track-note').tap()
  await expect(noteHere(phone)).toBeFocused()
  const field = (await phone
    .getByTestId('mixing-recordings-note-popover')
    .boundingBox())!
  expect(field.x).toBeGreaterThanOrEqual(0)
  expect(field.x + field.width).toBeLessThanOrEqual(390)
  // Above where the phone's keyboard comes.
  expect(field.y + field.height).toBeLessThanOrEqual(844 / 2 + 50)
  await phone.keyboard.type('Too loud')
  await phone.keyboard.press('Enter')
  await expect(noteHere(phone)).toHaveCount(0)
  await expect
    .poll(async () => (await notesOf(request)).map(({ text }) => text))
    .toEqual(['Too loud'])
  const [note] = await notesOf(request)
  expect(Math.abs(note!.atMs - LONG_MS / 2)).toBeLessThan(5000)

  // Nothing says that by touch, so a button offers the same at the playhead.
  await phone.getByRole('button', { name: 'Add a note or a marker' }).tap()
  await expect(menuRow(phone, 'marker')).toBeVisible()
  await menuRow(phone, 'note').tap()
  await phone.keyboard.type('At the start')
  await phone.keyboard.press('Enter')
  await expect
    .poll(
      async () =>
        (await notesOf(request)).map(({ text, atMs }) => [text, atMs])[0],
    )
    .toEqual(['At the start', 0])
  await context.close()
  await dropNotes(request)
})

test('with many tracks on a phone, Back to the playhead stays in reach, and the open menu covers it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // Its sound is still being read, for minutes on a long service: a message says so over the timeline.
  const waveform = '**/api/mixing/tools/recording_waveform'
  await page.route(waveform, (route) =>
    route.fulfill({
      json: { data: { tracks: {}, reading: true, error: null } },
    }),
  )
  await openRecording(page, MANY)
  const reading = page.getByTestId('mixing-recordings-waveform-status')
  await expect(reading).toBeVisible()
  await zoomAllIn(page)
  await timeline(page).evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
  const back = page.getByTestId('mixing-recordings-to-playhead')
  await expect(back).toBeVisible()
  /** What a tap in the middle of where the button is would hit. */
  const box = (await back.boundingBox())!
  const isHit = () =>
    back.evaluate(
      (el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)),
      [box.x + box.width / 2, box.y + box.height / 2],
    )
  expect(await isHit(), 'the button is in reach').toBe(true)
  // The sideways scroll bar is at its lower edge: above the tabs, with the message and once it is gone.
  const barIsAboveTabs = async () => {
    const lanes = (await timeline(page).boundingBox())!
    const tabs = (await page.getByTestId('mobile-tab-bar').boundingBox())!
    expect(lanes.y + lanes.height).toBeLessThanOrEqual(tabs.y)
  }
  await barIsAboveTabs()
  await page.unroute(waveform)
  await expect(reading).toHaveCount(0)
  await barIsAboveTabs()

  await page.getByTestId('phone-menu-button').click()
  await expect.poll(isHit, 'the menu covers it').toBe(false)
  await page.keyboard.press('Escape')
  await expect.poll(isHit).toBe(true)
  await back.click()
  await expect(back).toHaveCount(0)
  await expect
    .poll(() => timeline(page).evaluate((el) => el.scrollLeft))
    .toBe(0)
})

test('zoomed in, the ruler says over the part in sight what a right-click there does', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await zoomAllIn(page)
  const seen = (await timeline(page).boundingBox())!
  const { y } = (await ruler(page).boundingBox())!
  await page.mouse.move(seen.x + seen.width - 60, y + 8)
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toContainText('right-click to add a note or a marker')
  const box = (await tooltip.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(seen.x)
  expect(box.x + box.width).toBeLessThanOrEqual(seen.x + seen.width)
})

test('who may only look is not told of a right-click that adds notes', async ({
  browser,
  baseURL,
  page,
  request,
}) => {
  const wave = (of: Page) => of.getByTestId('mixing-recordings-waveform-1')
  const says = async (of: Page) => {
    await openRecording(of, LONG)
    const ruler = of.getByTestId('mixing-recordings-ruler')
    await expect(ruler).toHaveAttribute('data-tooltip', /move the playhead/)
    return (await ruler.getAttribute('data-tooltip'))!
  }
  expect(await says(page)).toContain('right-click to add a note or a marker')

  await dropNotes(request)
  await addNote(request, 'Sermon starts', LONG_MS / 2)
  const token = await loginToken(
    baseURL!,
    await createUser(request, ['mixing.view']),
  )
  const context = await browser.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  })
  await context.addCookies([{ name: 'user_auth', value: token, url: baseURL! }])
  const viewer = await context.newPage()
  expect(await says(viewer)).not.toContain('right-click')
  await expect(viewer.getByTestId('mixing-recordings-marker')).toHaveCount(0)
  // A note is only read.
  await ruler(viewer).getByRole('button').click()
  const notes = viewer.getByTestId('mixing-recordings-notes')
  await expect(notes).toContainText('Sermon starts')
  await expect(notes.getByRole('button')).toHaveCount(1)
  await viewer.keyboard.press('Escape')
  await wave(viewer).click({ button: 'right' })
  await expect(noteMenu(viewer)).toHaveCount(0)
  await context.close()
  await dropNotes(request)
})

/** To another page and back, as the browser's Back does it. */
async function leaveAndReturn(page: Page, meanwhile = async () => {}) {
  // Left once its last scroll was told, which the browser does in a frame.
  await page.evaluate(
    () =>
      new Promise((told) =>
        requestAnimationFrame(() => requestAnimationFrame(told)),
      ),
  )
  await page.evaluate(() => history.pushState({}, '', '/songs'))
  await expect(page.getByTestId('mixing-recordings')).toHaveCount(0)
  await meanwhile()
  await page.goBack()
  await expect(page.getByTestId('mixing-recordings-player')).toBeVisible()
  // What could move it again starts just after it shows: nothing may, for a while.
  await page.waitForTimeout(500)
}

test('gone back to, Recordings is as it was left: the view, the place chosen and the note half typed', async ({
  page,
  request,
}) => {
  await dropNotes(request)
  await page.setViewportSize({ width: 1440, height: 900 })
  await openRecording(page, LONG)
  await zoomAllIn(page)
  const playhead = page.getByTestId('mixing-recordings-playhead')
  const back = page.getByTestId('mixing-recordings-to-playhead')
  const scrolled = () => timeline(page).evaluate((e) => e.scrollLeft)

  await test.step('it still follows the playhead, which went on', async () => {
    await tool(request, 'playback_start', { recordingId: LONG })
    await expect(row(page, LONG)).toHaveAttribute('data-playback', 'playing')
    // Near the right edge: it goes past it on the other page.
    const view = (await timeline(page).boundingBox())!
    const edgeMs = await momentAt(page, view.x + view.width)
    await tool(request, 'playback_update', {
      seekMs: Math.round(edgeMs - 1500),
    })
    await expect(playhead).toBeInViewport()
    expect(await scrolled()).toBe(0)
    await leaveAndReturn(page, async () => {
      await expect(section(page)).toHaveAttribute('data-state', 'playing')
      await expect
        .poll(async () => (await playback(request))!.positionMs)
        .toBeGreaterThan(edgeMs + 1000)
    })
    await expect.poll(scrolled).toBeGreaterThan(100)
    await expect(playhead).toBeInViewport()
    await expect(back).toHaveCount(0)
  })

  await test.step('scrolled away from it, it stays there', async () => {
    await timeline(page).hover()
    await page.mouse.wheel(-20_000, 0)
    await expect(back).toBeVisible()
    await page.mouse.wheel(3000, 0)
    await expect.poll(scrolled).toBe(3000)
    await leaveAndReturn(page)
    await expect(back).toBeVisible()
    expect(await scrolled()).toBe(3000)
    // The sound is drawn over all of the part in sight: from the tracks' names on.
    const view = (await timeline(page).boundingBox())!
    const names = (await page
      .getByTestId('mixing-recordings-names')
      .boundingBox())!
    const sound = (await page
      .getByTestId('mixing-recordings-waveform-1')
      .locator('canvas')
      .boundingBox())!
    expect(sound.x).toBeLessThanOrEqual(names.x + names.width)
    expect(sound.x + sound.width).toBeGreaterThanOrEqual(view.x + view.width)
  })

  await test.step('a note half typed leaves with its page, and is back with it', async () => {
    const box = (await timeline(page).boundingBox())!
    await page.mouse.click(box.x + box.width - 200, box.y + 80, {
      button: 'right',
    })
    await menuRow(page, 'note').click()
    await expect(noteHere(page)).toBeFocused()
    await page.keyboard.type('Half a no')
    await leaveAndReturn(page, () => expect(noteHere(page)).toHaveCount(0))
    await expect(noteHere(page)).toHaveValue('Half a no')
    await expect(noteHere(page)).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(noteHere(page)).toHaveCount(0)
    expect(await notesOf(request)).toEqual([])
  })

  await test.step('a press on another page keeps the note, and leaves no field behind', async () => {
    const box = (await timeline(page).boundingBox())!
    await page.mouse.click(box.x + box.width - 200, box.y + 80, {
      button: 'right',
    })
    await menuRow(page, 'note').click()
    await page.keyboard.type('Sermon starts')
    // Saved only once the page is gone.
    let save = () => {}
    const left = new Promise<void>((resolve) => {
      save = resolve
    })
    await page.route('**/recording_note_add', async (route) => {
      await left
      await route.continue()
    })
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page.getByTestId('mixing-recordings')).toHaveCount(0)
    save()
    await expect.poll(async () => (await notesOf(request)).length).toBe(1)
    await page.goBack()
    await expect(ruler(page).getByRole('button')).toHaveCount(1)
    await expect(noteHere(page)).toHaveCount(0)
    await page.unroute('**/recording_note_add')
    await dropNotes(request)
  })
  await tool(request, 'playback_stop')

  await test.step('once it ended, a place chosen since is where Play starts', async () => {
    await openRecording(page, SHORT)
    const position = page.getByTestId('mixing-recordings-position')
    await tool(request, 'playback_start', { recordingId: SHORT, startMs: 5000 })
    await expect(row(page, SHORT)).toHaveAttribute('data-playback', 'playing')
    await expect(row(page, SHORT)).not.toHaveAttribute('data-playback')
    await expect(position).toHaveText('0:00.0')
    const times = (await ruler(page).boundingBox())!
    await page.mouse.click(times.x + times.width / 2, times.y + 5)
    await expect(position).toHaveText(/^0:0[23]/)
    const chosen = await position.innerText()
    await leaveAndReturn(page)
    await expect(position).toHaveText(chosen)
    await page.getByTestId('mixing-recordings-play').click()
    await expect
      .poll(async () => (await playback(request))?.positionMs)
      .toBeGreaterThan(2000)
  })
})

test('on a phone an opened recording shows its whole player; gone back to, the list stays where it was scrolled', async ({
  page,
  request,
}) => {
  await tool(request, 'playback_start', { recordingId: LONG })
  // The last in the list, with more tracks than the screen holds, and the first.
  for (const size of [{ width: 390, height: 844 }, SMALL_PHONE]) {
    await page.setViewportSize(size)
    for (const id of [MANY, LONG]) {
      await openRecording(page, id)
      await expect.poll(() => playerIsWhole(page)).toBe(true)
    }
  }

  const scroll = () =>
    page
      .getByTestId('mixing-recordings')
      .evaluate((all) => all.closest('[data-page-scroll]')!.scrollTop)
  await scrollPageTo(page, 40)
  await expect.poll(scroll).toBe(40)
  await leaveAndReturn(page)
  expect(await scroll()).toBe(40)
  expect(await playerIsWhole(page)).toBe(false)

  // Its name in the menu still brings the player up.
  await page.evaluate(() => history.pushState({}, '', '/songs'))
  await expect(page.getByTestId('mixing-recordings')).toHaveCount(0)
  await page.getByTestId('phone-menu-button').click()
  await page.getByTestId('sidebar-recording-open').click()
  await expect.poll(() => playerIsWhole(page)).toBe(true)
})
