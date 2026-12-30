import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixingTab } from './helpers/mixing-tabs'
import { withDatabase } from './helpers/plain-secrets'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { soundIsRead } from './helpers/recording-sound'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * The Recordings view (Mixing › Recordings) on the practice mixer: record
 * through the Record panel (changing the USB routing), watch the live
 * meters, add a note, stop, open the recording in the player with its 32
 * lanes, play it through the console with a track muted, rename, delete.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

interface RecordingNote {
  id: string
  text: string
  atMs: number | null
  marker: { id: number; name: string } | null
}

interface Marker {
  id: number
  name: string
  note: string
  recordingId: string | null
  recordingAtMs: number | null
}

interface Recording {
  id: string
  name: string
  status: string
  durationMs: number
  notes: RecordingNote[]
}

async function recordingNamed(request: APIRequestContext, name: string) {
  const { recordings } = await tool<{ recordings: Recording[] }>(
    request,
    'recording_list',
  )
  return recordings.find((r) => r.name === name)
}

interface Playback {
  status: string
  tracks: { index: number; mute: boolean }[]
}

async function playback(request: APIRequestContext) {
  return (await tool<{ playback: Playback | null }>(request, 'playback_status'))
    .playback
}

/** A take of a few seconds recorded through the tools, for the player's tests. */
async function shortTake(request: APIRequestContext, name: string) {
  const started = await tool<{ recording: Recording }>(
    request,
    'recording_start',
    { name, routing: 'apply' },
  )
  await expect
    .poll(async () => (await recordingNamed(request, name))?.durationMs)
    .toBeGreaterThan(2500)
  await tool(request, 'recording_stop', {
    recordingId: started.recording.id,
  })
  return started.recording
}

/** Repeats a section: a take of seconds stops by itself, on a busy computer before the test looks. */
async function repeat(page: Page) {
  await page.getByTestId('mixing-recordings-loop').click()
  await expect(page.getByTestId('mixing-recordings-loop-region')).toBeVisible()
}

/** Opens a recording in the player from its row. */
async function openInPlayer(page: Page, recording: Recording) {
  await page
    .getByTestId(`mixing-recordings-row-${recording.id}`)
    .locator('button[aria-pressed]')
    .click()
  const player = page.getByTestId('mixing-recordings-player')
  await expect(player).toBeVisible()
  return player
}

/** The lane headers start where the waveforms do: under the timeline's head (band, ruler and its 1px border). */
async function expectLanesAligned(page: Page) {
  // Measured one after the other: what shows above the player as it opens may move them in between.
  await expect(async () => {
    const ruler = (await page
      .getByTestId('mixing-recordings-ruler')
      .boundingBox())!
    const lane = (await page
      .getByTestId('mixing-recordings-lane-1')
      .boundingBox())!
    expect(Math.abs(lane.y - (ruler.y + ruler.height + 1))).toBeLessThan(0.5)
  }).toPass()
}

/** How many of a canvas's pixels are clearly green: the `meter` colour. */
async function greenInk(page: Page, testId: string): Promise<number> {
  return page
    .getByTestId(testId)
    .locator('canvas')
    .evaluate((node) => {
      const canvas = node as HTMLCanvasElement
      const { data } = canvas
        .getContext('2d')!
        .getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let at = 0; at < data.length; at += 4) {
        const [r, g, b] = [data[at]!, data[at + 1]!, data[at + 2]!]
        if (g > r + 40 && g > b + 20) count++
      }
      return count
    })
}

test.describe('Mixing: the Recordings view', () => {
  const name = `Sunday ${Date.now()}`
  const renamed = `${name} (rehearsal)`

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    // Nothing left running by another spec on this server.
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/tools/recording_stop', { data: {} })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/playback_stop', { data: {} })
    await request.post('/api/mixing/disconnect')
  })

  test('records, plays back, renames and deletes a recording', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const view = page.getByTestId('mixing-recordings')
    await expect(view).toBeVisible()

    // Record through the panel, applying the routing it shows.
    await page.getByTestId('mixing-recordings-record').click()
    const panel = page.getByTestId('mixing-recordings-record-panel')
    await expect(panel).toBeVisible()
    await expect(
      panel.getByTestId('mixing-recordings-routing-changes'),
    ).toBeVisible()
    await page.getByTestId('mixing-recordings-record-name').fill(name)
    await page.getByTestId('mixing-recordings-record-apply').click()

    // The live strip: one meter per track, drawing the band's levels.
    const live = page.getByTestId('mixing-recordings-live')
    await expect(live).toBeVisible({ timeout: 20_000 })
    await expect(panel).toBeHidden()
    await expect(
      live.locator('[data-testid^="mixing-recordings-meter-"]'),
    ).toHaveCount(32)
    await expect
      .poll(() => greenInk(page, 'mixing-recordings-meter-1'))
      .toBeGreaterThan(0)

    // A note at this moment.
    await page
      .getByTestId('mixing-recordings-live-note')
      .fill('Snare mic swapped')
    await page.getByTestId('mixing-recordings-live-note').press('Enter')
    await expect
      .poll(async () => (await recordingNamed(request, name))?.notes.length)
      .toBe(1)

    // Long enough to play back: two seconds of audio.
    await expect
      .poll(async () => (await recordingNamed(request, name))?.durationMs)
      .toBeGreaterThan(2000)
    // Nothing lost, so no warning.
    await expect(live.getByTestId('mixing-recordings-dropped')).toHaveCount(0)
    await page.getByTestId('mixing-recordings-live-stop').click()
    await expect(live).toBeHidden({ timeout: 20_000 })

    // Its row, opened in the player with a lane per track.
    const recording = (await recordingNamed(request, name))!
    expect(recording.status).toBe('done')
    const row = page.getByTestId(`mixing-recordings-row-${recording.id}`)
    await expect(row).toContainText(name)
    await row.locator('button[aria-pressed]').click()
    const player = page.getByTestId('mixing-recordings-player')
    await expect(player).toBeVisible()
    await expect(
      player.locator('[data-testid^="mixing-recordings-lane-"]'),
    ).toHaveCount(32)
    await soundIsRead(request, recording.id)
    await expect(
      player.getByTestId('mixing-recordings-waveform-status'),
    ).toHaveCount(0)
    await player
      .getByTestId('mixing-recordings-ruler')
      .getByRole('button')
      .hover()
    await expect(page.getByRole('tooltip')).toContainText('Snare mic swapped')

    // Play through the console, mute a track while it plays, stop.
    await repeat(page)
    await page.getByTestId('mixing-recordings-play').click()
    await expect
      .poll(async () => (await playback(request))?.status)
      .toBe('playing')
    await page.getByTestId('mixing-recordings-mute-3').click()
    await expect(page.getByTestId('mixing-recordings-mute-3')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect
      .poll(
        async () =>
          (await playback(request))?.tracks.find((t) => t.index === 3)?.mute,
      )
      .toBe(true)
    await page.getByTestId('mixing-recordings-stop').click()
    await expect.poll(() => playback(request)).toBeNull()

    // Rename from the row's menu.
    await page.getByTestId(`mixing-recordings-menu-${recording.id}`).click()
    await page.getByTestId('mixing-recordings-menu-rename').click()
    const field = page.getByTestId('mixing-recordings-rename')
    await field.fill(renamed)
    await field.press('Enter')
    await expect(row).toContainText(renamed)
    expect((await recordingNamed(request, renamed))?.id).toBe(recording.id)

    // Delete asks first, then the row is gone.
    await page.getByTestId(`mixing-recordings-menu-${recording.id}`).click()
    await page.getByTestId('mixing-recordings-menu-delete').click()
    const confirm = page.getByTestId('mixing-recordings-delete-confirm')
    await expect(confirm).toBeVisible()
    await confirm.getByRole('button', { name: 'Delete' }).click()
    await expect(row).toHaveCount(0)
    expect(await recordingNamed(request, renamed)).toBeUndefined()
  })

  test('a marker put while it records is in the recording at its moment, with one note for both places, which agents read', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000)
    const take = `Marked ${Date.now()}`
    const markers = () => tool<Marker[]>(request, 'osc_list_markers')
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    const flag = page.getByTestId('mixing-changes-marker')
    await expect(flag).toBeVisible()
    const { recording } = await tool<{ recording: Recording }>(
      request,
      'recording_start',
      { name: take, routing: 'apply' },
    )
    const length = async () =>
      (await recordingNamed(request, take))?.durationMs ?? 0
    await expect.poll(length).toBeGreaterThan(1000)
    // Paused, the time runs on but the audio doesn't.
    await tool(request, 'recording_pause')
    await page.waitForTimeout(1500)
    await tool(request, 'recording_resume')
    const before = await length()
    await flag.click()
    await expect(
      page.getByRole('textbox', { name: "The marker's note" }),
    ).toBeFocused()
    await page.keyboard.type('The choir was too quiet')
    await page.keyboard.press('Enter')
    await expect
      .poll(async () => (await markers())[0])
      .toMatchObject({
        note: 'The choir was too quiet',
        recordingId: recording.id,
      })
    const [marker] = await markers()
    const after = await length()
    // Where the audio was when the flag was pressed, the pause left out.
    expect(marker!.recordingAtMs).toBeGreaterThanOrEqual(before - 300)
    expect(marker!.recordingAtMs).toBeLessThanOrEqual(after + 300)
    await expect.poll(length).toBeGreaterThan(2500)
    await tool(request, 'recording_stop', { recordingId: recording.id })

    await soundIsRead(request, recording.id)
    await openMixingTab(page, 'recordings')
    await page
      .getByTestId(`mixing-recordings-row-${recording.id}`)
      .locator('button[aria-pressed]')
      .click()
    const player = page.getByTestId('mixing-recordings-player')
    // In one dot with the note the pause left there.
    const dot = player
      .getByTestId('mixing-recordings-ruler')
      .locator(`[data-tooltip*="${marker!.name} · The choir was too quiet"]`)
    await dot.click()
    const row = page.getByTestId(`mixing-recordings-note-marker-${marker!.id}`)
    await expect(row).toContainText(marker!.name)
    await expect(row).toContainText('The choir was too quiet')

    // Written on in the recording: the same note in Changes, and for agents in both.
    await row.getByRole('button', { name: 'Edit note' }).click()
    const field = row.getByRole('textbox', { name: 'Edit note' })
    await field.fill('The choir was too quiet in the first verse')
    await field.press('Enter')
    await expect
      .poll(async () => (await markers())[0]?.note)
      .toBe('The choir was too quiet in the first verse')
    const listed = (await recordingNamed(request, take))?.notes.find(
      (note) => note.marker?.id === marker!.id,
    )
    expect(listed).toMatchObject({
      text: 'The choir was too quiet in the first verse',
      atMs: marker!.recordingAtMs,
      marker: { name: marker!.name },
    })

    // Taken out of the recording, the marker stays in Changes; the next one put is in no recording.
    await row.getByRole('button', { name: 'Delete note' }).click()
    await expect(row).toHaveCount(0)
    expect((await markers())[0]).toMatchObject({
      id: marker!.id,
      note: 'The choir was too quiet in the first verse',
      recordingId: null,
    })
    await openMixingTab(page, 'mixer')
    await flag.click()
    await expect
      .poll(async () => (await markers())[0])
      .toMatchObject({ note: '', recordingId: null, recordingAtMs: null })
    expect((await markers())[0]!.id).not.toBe(marker!.id)
    await tool(request, 'recording_delete', { recordingId: recording.id })
  })

  test('a recording that loses audio says how much while it records', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    // As the audio process reports it when the computer falls behind: 1.8 s at 48 kHz.
    await page.routeWebSocket(/\/ws$/, (ws) => {
      const server = ws.connectToServer()
      server.onMessage((message) => {
        const data = typeof message === 'string' ? JSON.parse(message) : null
        if (
          data?.type === 'mixing_recording_live' &&
          data.payload.kind === 'recording'
        ) {
          data.payload.droppedFrames = 86_400
          ws.send(JSON.stringify(data))
        } else {
          ws.send(message)
        }
      })
    })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const started = await tool<{ recording: Recording }>(
      request,
      'recording_start',
      { name: `Losing ${Date.now()}`, routing: 'apply' },
    )
    const live = page.getByTestId('mixing-recordings-live')
    await expect(live).toBeVisible({ timeout: 20_000 })
    await expect(live.getByTestId('mixing-recordings-dropped')).toContainText(
      '1.8 sec of audio lost: the computer fell behind.',
    )
    await tool(request, 'recording_stop', {
      recordingId: started.recording.id,
    })
    await tool(request, 'recording_delete', {
      recordingId: started.recording.id,
    })
  })

  test('a take that lost audio says how much in its row, in amber', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const take = await shortTake(request, `Lost ${Date.now()}`)
    // As the audio process reports it when the computer falls behind: 1.8 s at 48 kHz.
    const lose = () =>
      withDatabase(TEST_DB_PATH, (db) => {
        db.exec('PRAGMA busy_timeout = 5000')
        db.prepare(
          'UPDATE mixing_recordings SET dropped_frames = ? WHERE id = ?',
        ).run(86_400, take.id)
      })
    await setAppLanguage(page, 'en')
    const warning = page
      .getByTestId(`mixing-recordings-row-${take.id}`)
      .getByTestId('mixing-recordings-dropped')
    await expect(async () => {
      lose()
      await page.goto('/mixing/?view=recordings')
      // Short: the server saves the take once more as its files close, over what was written here; the next try writes
      // it again.
      await expect(warning).toHaveText('1.8 sec lost', { timeout: 5_000 })
    }).toPass()
    await expect(warning).toHaveAttribute(
      'data-tooltip',
      '1.8 sec of audio lost: the computer fell behind while recording',
    )
    // The `warning` token, not the hint grey.
    const colour = await warning.evaluate(
      (node) => getComputedStyle(node).color,
    )
    const token = await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue('--ch-warning')
        .trim(),
    )
    expect(token).not.toBe('')
    expect(colour).toBe(
      await page.evaluate((hex) => {
        const probe = document.createElement('span')
        probe.style.color = hex
        document.body.append(probe)
        const rgb = getComputedStyle(probe).color
        probe.remove()
        return rgb
      }, token),
    )

    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(warning).toHaveText('1,8 s pierdute')
    await tool(request, 'recording_delete', { recordingId: take.id })
  })

  test('the loop band, Space and the lanes from the keyboard', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const take = await shortTake(request, `Keys ${Date.now()}`)
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    await openInPlayer(page, take)
    await expectLanesAligned(page)

    // No loop: the band is a button that sets one at the playhead; its start then has the focus.
    const set = page.getByTestId('mixing-recordings-loop-set')
    await set.focus()
    await page.keyboard.press('Enter')
    await expect(
      page.getByTestId('mixing-recordings-loop-region'),
    ).toBeVisible()
    const start = page.getByRole('slider', { name: 'Section start' })
    await expect(start).toBeFocused()
    await expect(start).toHaveAttribute('aria-valuenow', '0')
    await page.keyboard.press('ArrowRight')
    await expect(start).toHaveAttribute('aria-valuenow', '1000')
    const end = page.getByRole('slider', { name: 'Section end' })
    const endMs = Number(await end.getAttribute('aria-valuenow'))
    await end.focus()
    await page.keyboard.press('ArrowLeft')
    await expect(end).toHaveAttribute('aria-valuenow', String(endMs - 1000))
    await expect(page.getByTestId('mixing-recordings-loop')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Delete clears it, and the focus goes back to the band.
    await page.keyboard.press('Delete')
    await expect(page.getByTestId('mixing-recordings-loop-region')).toHaveCount(
      0,
    )
    await expect(set).toBeFocused()

    // A button reached with the keyboard keeps Space: it toggles M, nothing plays.
    const mute1 = page.getByTestId('mixing-recordings-mute-1')
    await mute1.focus()
    await page.keyboard.press('Space')
    await expect(mute1).toHaveAttribute('aria-pressed', 'true')
    expect(await playback(request)).toBeNull()

    // A button clicked with the pointer leaves Space to play, as in Ableton.
    await repeat(page)
    const mute2 = page.getByTestId('mixing-recordings-mute-2')
    await mute2.click()
    await expect(mute2).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.press('Space')
    await expect
      .poll(async () => (await playback(request))?.status)
      .toBe('playing')
    await expect(mute2).toHaveAttribute('aria-pressed', 'true')
    await tool(request, 'playback_stop')
    await tool(request, 'recording_delete', { recordingId: take.id })
  })

  test('on a phone the player keeps 44px targets', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const take = await shortTake(request, `Phone ${Date.now()}`)
    await page.setViewportSize({ width: 390, height: 844 })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const player = await openInPlayer(page, take)
    for (const testId of [
      'mixing-recordings-loop-band',
      'mixing-recordings-ruler',
      'mixing-recordings-play',
      'mixing-recordings-mute-1',
      'mixing-recordings-solo-1',
    ]) {
      const box = (await player.getByTestId(testId).boundingBox())!
      expect(box.height, testId).toBeGreaterThanOrEqual(44)
    }
    await expectLanesAligned(page)
    // The player fits the phone: nothing in it scrolls sideways.
    expect(
      await player.evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true)
    // Play from the phone.
    await repeat(page)
    await player.getByTestId('mixing-recordings-play').click()
    await expect
      .poll(async () => (await playback(request))?.status)
      .toBe('playing')
    await tool(request, 'playback_stop')
    await tool(request, 'recording_delete', { recordingId: take.id })
  })

  test('in Romanian the routing and a refusal read in Romanian', async ({
    page,
    request,
  }) => {
    test.setTimeout(60_000)
    const take = await shortTake(request, `Ro ${Date.now()}`)
    await setAppLanguage(page, 'ro')
    await page.goto('/mixing/?view=recordings')
    await page.getByTestId('mixing-recordings-record').click()
    const panel = page.getByTestId('mixing-recordings-record-panel')
    // The server's routing plan, said by the app: "Placa 17-24 duce AN17-24 (intrările 17-24)".
    const changes = panel.getByTestId('mixing-recordings-routing-changes')
    await expect(changes).toContainText(
      /Placa (\d+)-(\d+) duce AN\d+-\d+ \(intrările \d+-\d+\)/,
    )
    await expect(changes).not.toContainText('carries')

    // A recording refused while a playback runs names it, in Romanian.
    await tool(request, 'playback_start', { recordingId: take.id })
    await page.getByTestId('mixing-recordings-record-apply').click()
    await expect(panel.getByRole('alert')).toContainText(
      `„${take.name}” se redă. Oprește întâi redarea.`,
    )
    await tool(request, 'playback_stop')
    await tool(request, 'recording_delete', { recordingId: take.id })
  })

  test('Import opens in a modal whose browser goes up to the top of the disk', async ({
    page,
  }) => {
    test.skip(process.platform === 'win32', 'Windows paths start at a drive')
    await setAppLanguage(page, 'en')
    await page.goto('/mixing/?view=recordings')
    const open = page.getByTestId('mixing-recordings-import')
    await open.click()
    const dialog = page.getByRole('dialog', { name: 'Import' })
    await expect(dialog).toBeVisible()
    // Modal: the page behind it is inert.
    expect(await dialog.evaluate((d) => d.matches(':modal'))).toBe(true)
    const crumbs = dialog.getByRole('navigation', { name: 'Folder' })
    await crumbs.getByRole('button', { name: '/', exact: true }).click()
    await expect(crumbs.getByRole('button')).toHaveCount(1)
    await expect(
      page.getByTestId('mixing-recordings-import-entries'),
    ).toContainText(process.platform === 'darwin' ? 'Users' : 'home')

    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(open).toBeFocused()
  })
})
