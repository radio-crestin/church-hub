import {
  globSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { buildHymnFile, buildMidiFile } from './helpers/midi-file'
import { stopMusic } from './helpers/stop-music'
import { FAKE_AUDIO_PORT } from '../playwright.config'

/**
 * Music files and the songs they play (T-375): Church Hub suggests the pairs
 * by number and title and a person confirms, changes or removes each, from
 * the music and from the song; the player shows its song on the screens, the
 * slides in time with the music, track after track; the times are corrected
 * by ear; a tune plays again until the song's last verse, or once; a
 * presentation takes the song's own MIDI file.
 */

const SECONDS = 9
/** Three songs, their files named by number, as the church's are. */
const NUMBERS = [871, 872, 873] as const
const titleOf = (number: number) => `${number} - Cântarea ${number}`
const fileOf = (number: number) => `${number}cart.mid`
const versesOf = (number: number) =>
  ['întâi', 'a doua', 'a treia'].map((verse) => `Strofa ${verse} din ${number}`)

/** Where the test server, run from source, keeps the sound it made. */
const MIDI_CACHE = fileURLToPath(new URL('../../../data/midi', import.meta.url))

interface MusicFile {
  id: number
  filename: string
  song: { id: number; title: string } | null
}

const songIds = new Map<number, number>()
let files: MusicFile[] = []
let categoryId = 0
let folderId = 0
let playlistId = 0
let directory = ''
let stopFakeAudio: (() => void) | undefined

async function api<T>(
  request: APIRequestContext,
  method: string,
  path: string,
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(path, { method, data })
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true)
  return (await response.json()).data as T
}

const fileId = (number: number) =>
  files.find((file) => file.filename === fileOf(number))!.id

/** Every file linked to its song, with its verses at these seconds. */
async function linkAll(request: APIRequestContext, times: number[][]) {
  await api(request, 'POST', '/api/music/song-links', {
    links: NUMBERS.map((number) => ({
      fileId: fileId(number),
      songId: songIds.get(number),
    })),
  })
  for (const [index, number] of NUMBERS.entries()) {
    await api(request, 'PUT', `/api/music/files/${fileId(number)}/timing`, {
      verseTimes: times[index],
      repeats: 1,
    })
  }
}

test.beforeAll(async ({ request }) => {
  stopFakeAudio = await startFakeAudioServer()
  // Songs are numbered in their songbook, which is their category.
  const songbook = await api<{ id: number }>(
    request,
    'POST',
    '/api/categories',
    { name: `E2E Songbook ${Date.now()}` },
  )
  categoryId = songbook.id
  directory = realpathSync(mkdtempSync(join(tmpdir(), 'song-music-')))
  for (const number of NUMBERS) {
    writeFileSync(join(directory, fileOf(number)), buildMidiFile(SECONDS))
    const song = await api<{ id: number }>(request, 'POST', '/api/songs', {
      title: titleOf(number),
      categoryId,
      slides: versesOf(number).map((content, sortOrder) => ({
        content,
        sortOrder,
        label: `V${sortOrder + 1}`,
      })),
    })
    songIds.set(number, song.id)
  }
  const folder = await api<{ id: number }>(
    request,
    'POST',
    '/api/music/folders',
    { path: directory, name: 'E2E MIDI' },
  )
  folderId = folder.id
  await api(request, 'POST', `/api/music/folders/${folderId}/sync`)
  files = await api(request, 'GET', `/api/music/files?folderId=${folderId}`)
  expect(files).toHaveLength(NUMBERS.length)

  const playlist = await api<{ id: number }>(
    request,
    'POST',
    '/api/music/playlists',
    { name: 'E2E colinde' },
  )
  playlistId = playlist.id
  for (const number of NUMBERS) {
    await api(request, 'POST', `/api/music/playlists/${playlistId}/items`, {
      fileId: fileId(number),
    })
  }
})

test.afterAll(async ({ request }) => {
  // The library is the suite's: other specs count its tracks.
  await request.delete(`/api/music/playlists/${playlistId}`)
  await request.delete(`/api/music/folders/${folderId}`)
  for (const id of songIds.values()) await request.delete(`/api/songs/${id}`)
  await request.delete(`/api/categories/${categoryId}`)
  rmSync(directory, { recursive: true, force: true })
  stopFakeAudio?.()
})

test.beforeEach(({ page }) => setAppLanguage(page, 'en'))
test.afterEach(async ({ page, request }) => {
  await stopMusic(page)
  await request.post('/api/music/song-show/stop')
  await request.post('/api/presentation/clear-temporary')
})

const row = (page: Page, number: number) =>
  page.getByTestId('music-track-row').filter({ hasText: `${number}cart` })

async function openFolder(page: Page) {
  await page.goto('/music')
  await page.getByRole('button', { name: /E2E MIDI/ }).click()
  await expect(page.getByTestId('music-track-row')).toHaveCount(NUMBERS.length)
}

/** Waits until the player's clock says this many seconds, or more. */
const musicReaches = (page: Page, seconds: number) =>
  expect
    .poll(
      async () => {
        const clock = await page.getByTestId('music-current-time').innerText()
        const [minutes, rest] = clock.split(':').map(Number)
        return minutes * 60 + rest
      },
      { timeout: 15_000, intervals: [200] },
    )
    .toBeGreaterThanOrEqual(seconds)

/** What the audio server was asked with this command, each time. */
async function audioCalls(request: APIRequestContext, path: string) {
  const response = await request.get(
    `http://127.0.0.1:${FAKE_AUDIO_PORT}/calls`,
  )
  const calls = (await response.json()) as { path: string; body: unknown }[]
  return calls.filter((call) => call.path === path).map((call) => call.body)
}

/** What the screens show: the song's title and slide, and whether it is hidden. */
async function onScreens(request: APIRequestContext) {
  const state = await api<{
    isHidden: boolean
    temporaryContent: {
      type: string
      data: { title: string; currentSlideIndex: number }
    } | null
  }>(request, 'GET', '/api/presentation/state')
  if (!state.temporaryContent) return null
  const { title, currentSlideIndex } = state.temporaryContent.data
  return { title, slide: currentSlideIndex, hidden: state.isHidden }
}

test('suggested songs are confirmed or refused, from the music and from the song', async ({
  page,
}) => {
  await openFolder(page)
  const unlinked = (number: number) =>
    page
      .getByTestId('music-track-row')
      .filter({ hasText: `Suggested: ${titleOf(number)}` })

  await expect(page.getByTestId('song-suggestions')).toContainText(
    '3 suggested songs',
  )
  await expect(unlinked(871)).toContainText('871cart')

  await test.step('only a confirmed song can go on the screens', async () => {
    await unlinked(871).click()
    await expect(unlinked(871)).toHaveAttribute('data-current', 'true')
    await expect(page.getByTestId('song-show-start')).toHaveCount(0)
    const shown = await page.request.post('/api/music/song-show/show')
    expect(shown.status()).toBe(409)
  })

  await test.step('one is refused, the others confirmed at once', async () => {
    await unlinked(873).getByTestId('song-suggestion-reject').click()
    await expect(page.getByTestId('song-suggestions')).toContainText(
      '2 suggested songs',
    )
    await page.getByTestId('song-suggestions-confirm-all').click()
    await expect(page.getByTestId('song-suggestions')).toHaveCount(0)
    await expect(row(page, 871).getByTestId('music-track-title')).toHaveText(
      titleOf(871),
    )
    // The player calls it by its song too, without another play.
    await expect(page.getByTestId('music-now-playing')).toContainText(
      titleOf(871),
    )
    await expect(page.getByTestId('song-show-start')).toBeVisible()
  })

  await test.step('the track opens its song, whose page lists the track', async () => {
    await row(page, 871).getByTestId('music-track-menu').click()
    await page.getByTestId('music-open-song').click()
    await expect(page).toHaveURL(`/songs/${songIds.get(871)}`)
    await expect(page.getByTestId('song-music-row')).toContainText(fileOf(871))
  })

  await test.step('the refused song gets its music from its own page', async () => {
    await page.goto(`/songs/${songIds.get(873)}`)
    const panel = page.getByTestId('song-music-panel')
    await expect(panel).toContainText('No music for this song yet.')
    await panel.getByTestId('song-music-add').click()
    const picker = page.getByTestId('music-file-picker')
    await picker.getByRole('textbox').fill('873')
    await expect(picker.getByTestId('music-file-option')).toHaveCount(1)
    await picker.getByTestId('music-file-option').click()
    await expect(panel.getByTestId('song-music-row')).toContainText(fileOf(873))

    // And removed again: it isn't suggested once more.
    await panel.getByTestId('song-music-unlink').click()
    await expect(panel).toContainText('No music for this song yet.')
  })
})

test('a playlist plays to its end with each song on the screens, its slides on time', async ({
  page,
  request,
}) => {
  // Three whole tracks, played in real time.
  test.setTimeout(90_000)
  await linkAll(request, [
    [0, 3, 6],
    [0, 2, 6],
    [0, 2, 4],
  ])
  await page.goto('/music')
  await page.getByRole('button', { name: /E2E colinde/ }).click()
  const queueAll = async () => {
    await page.getByTestId('music-view-actions').click()
    await page.getByTestId('music-view-queue-all').click()
  }
  // The queue is the server's: another spec may have left tracks in it.
  await queueAll()
  await page.getByTestId('music-clear-queue').click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(0)
  await queueAll()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(3)
  await page.getByTestId('music-queue-item').first().click()
  await page.getByTestId('song-show-start').click()

  await test.step('the slides of the first song change with the music', async () => {
    await expect(page.getByTestId('song-show-title')).toHaveText(titleOf(871))
    const seen = new Map<number, number>()
    await expect
      .poll(
        async () => {
          const shown = await onScreens(request)
          if (shown?.title === titleOf(871) && !seen.has(shown.slide)) {
            seen.set(shown.slide, Date.now() / 1000)
          }
          return seen.size
        },
        { timeout: 20_000, intervals: [100] },
      )
      .toBe(3)
    expect([...seen.keys()]).toEqual([0, 1, 2])
    expect(seen.get(2)! - seen.get(1)!).toBeGreaterThan(2)
    expect(seen.get(2)! - seen.get(1)!).toBeLessThan(4)
  })

  await test.step('the next song goes up by itself; a slide changed by hand stays', async () => {
    await expect(page.getByTestId('song-show-title')).toHaveText(titleOf(872), {
      timeout: 15_000,
    })
    await page.getByTestId('song-show-next').click()
    await page.getByTestId('song-show-next').click()
    await expect(page.getByTestId('song-show-position')).toHaveText('3 / 3')
    // The music gets to the second verse; the third stays up.
    await musicReaches(page, 3)
    expect(await onScreens(request)).toMatchObject({ slide: 2 })
    await page.getByTestId('song-show-follow').click()
    await expect(page.getByTestId('song-show-position')).toHaveText('2 / 3')
    await expect(page.getByTestId('song-show-follow')).toHaveCount(0)
  })

  await test.step('hidden, it stays hidden while the music goes on', async () => {
    await expect
      .poll(async () => (await onScreens(request))?.title, { timeout: 15_000 })
      .toBe(titleOf(873))
    await api(request, 'POST', '/api/presentation/clear')
    await expect
      .poll(async () => (await onScreens(request))?.slide, { timeout: 10_000 })
      .toBe(2)
    expect((await onScreens(request))?.hidden).toBe(true)
  })

  await test.step('the music ends and the screens are cleared', async () => {
    await expect.poll(() => onScreens(request), { timeout: 15_000 }).toBeNull()
    await expect(page.getByTestId('song-show')).toHaveCount(0)
  })
})

test('stopping the song leaves the music, and something else on screen wins', async ({
  page,
  request,
}) => {
  await linkAll(request, [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ])
  await openFolder(page)
  await row(page, 871).click()
  await page.getByTestId('song-show-start').click()
  await expect
    .poll(() => onScreens(request))
    .toMatchObject({
      title: titleOf(871),
    })
  await page.getByTestId('song-show-stop').click()
  await expect.poll(() => onScreens(request)).toBeNull()
  await expect(page.getByTestId('music-play-pause')).toHaveAttribute(
    'aria-label',
    'Pause',
  )

  await page.getByTestId('song-show-start').click()
  await expect(page.getByTestId('song-show')).toBeVisible()
  await api(request, 'POST', '/api/presentation/temporary-announcement', {
    content: '<p>Bun venit!</p>',
  })
  // The operator took over: the player lets go and never writes over it.
  await expect(page.getByTestId('song-show')).toHaveCount(0)
  await musicReaches(page, 6)
  const state = await api<{ temporaryContent: { type: string } }>(
    request,
    'GET',
    '/api/presentation/state',
  )
  expect(state.temporaryContent.type).toBe('announcement')
})

test('a song taken off while the connection was lost leaves the player too', async ({
  page,
  request,
}) => {
  await linkAll(request, [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ])
  let down = false
  let current: WebSocketRoute | null = null
  await page.routeWebSocket(/\/ws(\?|$)/, (socket) => {
    if (down) {
      void socket.close({ code: 1011, reason: 'E2E: server away' })
      return
    }
    current = socket
    socket.connectToServer()
  })
  await openFolder(page)
  await row(page, 871).click()
  await page.getByTestId('song-show-start').click()
  await expect(page.getByTestId('song-show')).toBeVisible()

  down = true
  await current!.close({ code: 1011, reason: 'E2E: server away' })
  await api(request, 'POST', '/api/music/song-show/stop')
  await expect.poll(() => onScreens(request)).toBeNull()
  await expect(page.getByTestId('song-show')).toBeVisible()

  // The back-off waits 10 s at most.
  down = false
  await expect(page.getByTestId('song-show')).toHaveCount(0, {
    timeout: 20_000,
  })
})

test('what the operator hid stays hidden past a track without a song', async ({
  page,
  request,
}) => {
  const slides = [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ]
  await linkAll(request, slides)
  await api(
    request,
    'DELETE',
    `/api/music/files/${fileId(872)}/songs/${songIds.get(872)}`,
  )
  await openFolder(page)
  await row(page, 871).click()
  await page.getByTestId('song-show-start').click()
  await expect
    .poll(() => onScreens(request))
    .toMatchObject({ title: titleOf(871), hidden: false })
  await api(request, 'POST', '/api/presentation/clear')

  await row(page, 872).click()
  await expect(page.getByTestId('song-show-none')).toBeVisible()
  expect(await onScreens(request)).toBeNull()

  await row(page, 873).click()
  await expect
    .poll(() => onScreens(request))
    .toMatchObject({ title: titleOf(873), hidden: true })
  // Followed again, from a slide chosen by hand: in time, and still hidden.
  await musicReaches(page, 3)
  await api(request, 'POST', '/api/music/song-show/show')
  expect(await onScreens(request)).toMatchObject({ slide: 2, hidden: true })
})

test('a file gone from the disk stays listed and puts nothing on the screens', async ({
  page,
  request,
}) => {
  await linkAll(request, [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ])
  const path = join(directory, fileOf(872))
  rmSync(path)
  try {
    await openFolder(page)
    await row(page, 872).click()
    await expect(row(page, 872)).toHaveAttribute('data-current', 'true')
    const shown = await request.post('/api/music/song-show/show')
    expect(shown.ok()).toBe(false)
    expect(await api(request, 'GET', '/api/music/song-show')).toMatchObject({
      showing: false,
    })
    // The next track plays on its own: nobody asked for its song.
    await row(page, 873).click()
    await musicReaches(page, 1)
    expect(await onScreens(request)).toBeNull()

    await page.goto(`/songs/${songIds.get(872)}`)
    await expect(page.getByTestId('song-music-row')).toContainText(fileOf(872))
    await expect(page.getByTestId('song-music-unlink')).toBeVisible()
  } finally {
    writeFileSync(path, buildMidiFile(SECONDS))
  }
})

test('a tune stopped before its sound is ready never plays', async ({
  request,
}) => {
  await linkAll(request, [
    [0, 1, 2],
    [0, 1, 2],
    [0, 1, 2],
  ])
  const url = `/api/music/files/${fileId(871)}/timing`
  let answered = false
  // Twenty times over, its sound takes a while: stopped until it answers.
  const playing = api(request, 'POST', `${url}/play`, { repeats: 20 }).finally(
    () => {
      answered = true
    },
  )
  while (!answered) await api(request, 'POST', `${url}/stop`)
  expect(await playing).toEqual({ audible: false, stopped: true })
})

test('verse times are corrected by ear and a short tune plays more times', async ({
  page,
  request,
}) => {
  await linkAll(request, [
    [0, 3, 6],
    [0, 3, 6],
    [0, 3, 6],
  ])
  const timing = async () =>
    (
      await api<{
        timing: {
          source: string
          parts: unknown[]
          seconds: number
          times: number[]
        }
      }>(request, 'GET', `/api/music/files/${fileId(871)}/timing`)
    ).timing

  await page.goto(`/songs/${songIds.get(871)}`)
  const dialog = page.getByTestId('schedule-midi-sync-modal')
  const times = dialog.getByTestId('schedule-midi-sync-time')
  await page.getByTestId('song-music-times').click()
  await expect(times).toHaveText(['0:00.0', '0:03.0', '0:06.0'])

  await test.step('half a second later, twice', async () => {
    const later = dialog.getByTestId('schedule-midi-sync-later')
    await later.nth(1).click()
    await later.nth(1).click()
    await dialog.getByTestId('schedule-midi-sync-save').click()
    await expect(dialog).toHaveCount(0)
    expect(await timing()).toMatchObject({ source: 'ear', times: [0, 4, 6] })
  })

  await test.step('the tune played three times is three times as long', async () => {
    await page.getByTestId('song-music-times').click()
    await dialog.getByTestId('music-timing-more').click()
    await dialog.getByTestId('music-timing-more').click()
    await expect(dialog.getByTestId('music-timing-repeats')).toHaveText('3')
    await dialog.getByTestId('schedule-midi-sync-save').click()
    await expect(dialog).toHaveCount(0)
    expect((await timing()).parts).toHaveLength(3)
    // And the two breaths between them.
    expect((await timing()).seconds).toBeGreaterThan(3 * SECONDS + 1)
    expect((await timing()).seconds).toBeLessThan(3 * SECONDS + 2.5)
    await expect(page.getByTestId('song-music-row')).toContainText(
      'played 3 times',
    )

    // And so the player plays it.
    await page.getByTestId('song-music-play').click()
    await page.goto('/music')
    await expect
      .poll(async () =>
        Number(await page.getByTestId('music-progress').getAttribute('max')),
      )
      .toBeGreaterThanOrEqual(3 * SECONDS)
  })
})

test('a presentation keeps its MIDI and verse times, and can take the song’s file', async ({
  page,
  request,
}) => {
  const songId = songIds.get(872)!
  const schedule = await api<{ id: number }>(
    request,
    'POST',
    '/api/schedules',
    { title: `E2E song music ${Date.now()}` },
  )
  const item = await api<{ id: number }>(
    request,
    'POST',
    `/api/schedules/${schedule.id}/items`,
    { songId },
  )
  const midiUrl = `/api/schedules/${schedule.id}/items/${item.id}/midi`
  const midiOf = async () =>
    (
      await api<{ items: { midi: Record<string, unknown> }[] }>(
        request,
        'GET',
        `/api/schedules/${schedule.id}`,
      )
    ).items[0].midi

  await request.put(`${midiUrl}?name=vechi.mid`, {
    headers: { 'Content-Type': 'audio/midi' },
    data: buildMidiFile(6),
  })
  await api(request, 'PUT', `${midiUrl}/verse-times`, {
    verseTimes: [0, 1.5, 4.5],
  })
  const before = await midiOf()

  await test.step('its sound is made again when it is opened without one', async () => {
    const sounds = () => globSync(join(MIDI_CACHE, `${before.hash}-*.wav`))
    await expect.poll(sounds).toHaveLength(1)
    rmSync(sounds()[0])
    await midiOf()
    await expect.poll(sounds).toHaveLength(1)
  })

  // Linking the song, and timing its file, never touches the presentation.
  await linkAll(request, [
    [0, 3, 6],
    [0, 2, 7],
    [0, 3, 6],
  ])
  expect(await midiOf()).toEqual(before)

  await page.goto(`/schedules/${schedule.id}`)
  await page.getByTestId('schedule-item-midi').click()
  await expect(page.getByTestId('schedule-item-midi-name')).toContainText(
    'vechi.mid',
  )
  await page.getByTestId('schedule-item-song-music-use').click()
  await expect(page.getByTestId('schedule-item-midi-name')).toContainText(
    fileOf(872),
  )
  expect(await midiOf()).toMatchObject({
    fileName: fileOf(872),
    verseTimes: [0, 2, 7],
  })

  await test.step('it plays until the last verse, or once, each with its times', async () => {
    const repeats = page.getByTestId('schedule-item-midi-repeats')
    const times = page.getByTestId('schedule-item-midi-sync-state')
    await expect(repeats).toBeChecked()
    await expect(times).toHaveText('Verses synced to the music')
    await repeats.click()
    await expect(repeats).not.toBeChecked()
    await expect(times).toHaveText('Verse times found in the music')
    // The file holds the three verses: they stay where they are sung.
    expect(await midiOf()).toMatchObject({
      repeatsVerses: false,
      verseTimes: [0, 2, 7],
    })
    await repeats.click()
    await expect(repeats).toBeChecked()
    await expect(times).toHaveText('Verses synced to the music')
    expect(await midiOf()).toMatchObject({ verseTimes: [0, 2, 7] })
  })
  await request.delete(`/api/schedules/${schedule.id}`)
})

test('a tune plays again until the last verse, or just once', async ({
  page,
  request,
}) => {
  // Two verses with their refrain, in real time, then one, twice.
  test.setTimeout(180_000)
  const file = join(directory, '874cart.mid')
  writeFileSync(file, buildHymnFile([8, 8, 6, 6], 2))
  const title = '874 - Cu refren'
  const song = await api<{ id: number }>(request, 'POST', '/api/songs', {
    title,
    categoryId,
    slides: [
      ['V1', 'Cântăm cu bucurie azi<br>Slăvim pe Domnul nostru azi'],
      ['C1', 'Aleluia, Doamne<br>Aleluia, Doamne'],
      ['V2', 'Cântăm cu bucurie ieri<br>Slăvim pe Domnul nostru ieri'],
      ['V3', 'Cântăm cu bucurie iar<br>Slăvim pe Domnul nostru iar'],
    ].map(([label, content], sortOrder) => ({ label, content, sortOrder })),
  })
  songIds.set(874, song.id)
  await api(request, 'POST', `/api/music/folders/${folderId}/sync`)
  const all = await api<MusicFile[]>(
    request,
    'GET',
    `/api/music/files?folderId=${folderId}`,
  )
  const hymn = all.find((other) => other.filename === '874cart.mid')!
  await api(request, 'POST', '/api/music/song-links', {
    links: [{ fileId: hymn.id, songId: song.id }],
  })

  const hymnRow = page
    .getByTestId('music-track-row')
    .filter({ hasText: '874cart' })
  const repeats = page.getByTestId('music-repeat-verses')
  const secondsLong = async () =>
    Number(await page.getByTestId('music-progress').getAttribute('max'))
  /** Plays it with its song on the screens; the slides seen until it ends. */
  const slidesOf = async (onSlide?: (slide: number) => Promise<void>) => {
    await hymnRow.click()
    await page.getByTestId('song-show-start').click()
    const seen: number[] = []
    await expect
      .poll(
        async () => {
          const shown = await onScreens(request)
          if (shown?.title === title && seen.at(-1) !== shown.slide) {
            seen.push(shown.slide)
            await onSlide?.(shown.slide)
          }
          return seen.length > 0 && shown?.title !== title
        },
        { timeout: 45_000, intervals: [100] },
      )
      .toBe(true)
    return seen
  }

  await page.goto('/music')
  await page.getByRole('button', { name: /E2E MIDI/ }).click()
  // The queue and the switch are the server's: an earlier test may have left
  // tracks that would play on after this one, or a failed try the switch off.
  await hymnRow.click()
  await repeats.waitFor()
  if (!(await repeats.isChecked())) await repeats.click()
  await expect(repeats).toBeChecked()
  await page.getByTestId('music-clear-queue').click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(0)
  await test.step('turned off as the second verse plays, it ends with its refrain', async () => {
    const seen = await slidesOf(async (slide) => {
      if (slide === 1) {
        await expect(repeats).toBeChecked()
        expect(await secondsLong()).toBeGreaterThan(24)
      }
      if (slide !== 2) return
      // Its slide goes up a moment before it is sung.
      await musicReaches(page, 10)
      await repeats.click()
    })
    expect(seen).toEqual([0, 1, 2, 3])
  })
  await test.step('off, the tune plays once: one verse and its refrain', async () => {
    await page.reload()
    const seen = await slidesOf(async (slide) => {
      if (slide !== 1) return
      await expect(repeats).not.toBeChecked()
      expect(await secondsLong()).toBeLessThan(9)
    })
    expect(seen).toEqual([0, 1])
  })
  const player = page.getByTestId('music-now-playing')
  const progress = page.getByTestId('music-progress')
  await test.step('off, the next song follows its one verse', async () => {
    await page.getByTestId('music-clear-queue').click()
    await hymnRow.click()
    await row(page, 871).click()
    await expect(player).toContainText('871')
    await hymnRow.click()
    await expect(player).toContainText('874')
    await expect(page.getByTestId('music-queue-item')).toHaveCount(2)
    await progress.fill('6')
    await expect(player).toContainText('871', { timeout: 10_000 })
  })
  await test.step('off, a stop just before the verse ends fades into no other verse', async () => {
    await hymnRow.click()
    await expect(player).toContainText('874')
    await expect.poll(secondsLong).toBeLessThan(9)
    await expect(page.getByTestId('music-play-pause')).toHaveAccessibleName(
      'Pause',
    )
    const played = (await audioCalls(request, '/play')).length
    // The verse ends at 8.2 s, before a fade of 3 s from here would.
    await progress.fill('5.5')
    await page.getByTestId('music-stop').click()
    await expect
      .poll(async () => (await audioCalls(request, '/stop')).slice(-2))
      .toEqual([{ fadeSeconds: 3 }, {}])
    await expect(page.getByTestId('music-stop')).toBeHidden()
    expect(await audioCalls(request, '/play')).toHaveLength(played)
  })
  // The switch is the server's: the other specs start with it on.
  await hymnRow.click()
  await repeats.click()
  await expect(repeats).toBeChecked()
  await test.step('on, a stop in its middle fades, and Play goes on to its last verse', async () => {
    await expect.poll(secondsLong).toBeGreaterThan(24)
    const played = (await audioCalls(request, '/play')).length
    await progress.fill('12')
    await musicReaches(page, 12)
    await page.getByTestId('music-stop').click()
    await expect(page.getByTestId('music-now-playing-title')).toHaveText(
      'Stopping…',
    )
    await page.getByTestId('music-play-pause').click()
    await expect(page.getByTestId('music-now-playing-title')).toHaveText(
      'Now playing',
    )
    await musicReaches(page, 13)
    expect(await audioCalls(request, '/play')).toHaveLength(played)
    // Past where one verse would end, up to the last one's end.
    await progress.fill(String((await secondsLong()) - 2))
    await musicReaches(page, 23)
    await expect(player).toContainText('874')
  })
})
