import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { englishWordsIn } from './helpers/english-words'

/**
 * Settings › People and bands (CH-291): a performer added with their voice and
 * monitor, a band with a song from the library (its key and tempo read from
 * the library) and a sound-only song, members picked from the people, and a
 * song taken off with Undo.
 */

const RUN = `${Date.now()}`

interface Performer {
  id: string
  name: string
  role: string
  voice: { type?: string; problems?: string[] }
  monitor: { kind?: string }
}

interface Band {
  id: string
  name: string
  memberIds: string[]
  songs: { id: string; songId: number | null; name: string }[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as T
}

test.describe('Mixing setup: people and bands', () => {
  /** What a test made, taken away after it. */
  const made = {
    songIds: [] as number[],
    bandIds: [] as string[],
    performerIds: [] as string[],
  }

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test.afterEach(async ({ request }) => {
    for (const bandId of made.bandIds.splice(0))
      await request.post('/api/mixing/tools/band_remove', {
        data: { bandId, confirm: true },
      })
    for (const performerId of made.performerIds.splice(0))
      await request.post('/api/mixing/tools/performer_remove', {
        data: { performerId, confirm: true },
      })
    for (const songId of made.songIds.splice(0))
      await request.delete(`/api/songs/${songId}`)
  })

  test('a performer with a voice, then a band with a library and a sound-only song', async ({
    page,
    request,
  }) => {
    const performerName = `Ana ${RUN}`
    const bandName = `Sunday team ${RUN}`
    const songTitle = `Ce bun e Domnul ${RUN}`
    const created = await request.post('/api/songs', {
      data: {
        title: songTitle,
        keyLine: 'Sol major',
        tempo: '76',
        slides: [{ content: 'Ce bun e Domnul', sortOrder: 0 }],
      },
    })
    expect(created.status()).toBe(201)
    const songId = (await created.json()).data.id as number
    made.songIds.push(songId)

    await page.goto('/mixing?view=settings&section=people')
    const section = page.getByTestId('mixing-people')
    await expect(section).toBeVisible()

    // A performer: name, role, voice, what to watch for, monitor.
    await page.getByTestId('mixing-people-add').click()
    const editor = page.getByTestId('mixing-people-editor')
    await editor.getByTestId('mixing-people-name').fill(performerName)
    await editor.getByTestId('mixing-people-role').selectOption('backing-vocal')
    await editor.getByTestId('mixing-people-voice-type').selectOption('alto')
    await editor.getByTestId('mixing-people-voice-level').selectOption('quiet')
    await editor.getByTestId('mixing-people-problem-sibilance').click()
    await editor.getByTestId('mixing-people-monitor-kind').selectOption('iem')
    await editor.getByTestId('mixing-people-save').click()

    const row = page
      .getByTestId('mixing-people-list')
      .getByRole('button', { name: new RegExp(performerName) })
    await expect(row).toBeVisible()
    await expect(row).toContainText('Backing vocal')
    await expect(row).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('mixing-people-sounds')).toBeVisible()
    await expect(page.getByTestId('mixing-people-notes')).toBeVisible()

    const performer = (
      await tool<{ performers: Performer[]; notInRoom: Performer[] }>(
        request,
        'performer_list',
      )
    ).notInRoom.find((p) => p.name === performerName)
    if (!performer) throw new Error('the performer was not saved')
    made.performerIds.push(performer.id)
    const saved = await tool<Performer>(request, 'performer_get', {
      performerId: performer.id,
    })
    expect(saved.role).toBe('backing-vocal')
    expect(saved.voice).toMatchObject({
      type: 'alto',
      level: 'quiet',
      problems: ['sibilance'],
    })
    expect(saved.monitor.kind).toBe('iem')

    // A band, its member and its songs.
    await page.getByTestId('mixing-people-tab-bands').click()
    await page.getByTestId('mixing-band-add').click()
    await page.getByTestId('mixing-band-name').fill(bandName)
    await page.getByTestId('mixing-band-vocalPlace').fill('On top, dry')
    await page.getByTestId('mixing-band-save').click()
    const bandRow = page
      .getByTestId('mixing-band-list')
      .getByRole('button', { name: new RegExp(bandName) })
    await expect(bandRow).toHaveAttribute('aria-pressed', 'true')
    const bandId = (await tool<Band[]>(request, 'band_list')).find(
      (b) => b.name === bandName,
    )?.id
    if (bandId) made.bandIds.push(bandId)

    await page.getByTestId(`mixing-band-member-${performer.id}`).click()
    await expect(
      page.getByTestId(`mixing-band-member-${performer.id}`),
    ).toHaveAttribute('aria-pressed', 'true')

    await page.getByTestId('mixing-band-add-library-song').click()
    await page.getByTestId('song-picker-search').fill(songTitle)
    await page
      .getByTestId('song-picker-row')
      .filter({ hasText: songTitle })
      .click()
    const librarySong = page.getByTestId(`mixing-band-song-song-${songId}`)
    await expect(librarySong).toContainText(songTitle)
    await expect(librarySong).toContainText('Song library')
    await expect(librarySong).toContainText('Sol major')
    await expect(librarySong).toContainText('76 bpm')
    // A library song's title, key and tempo are changed in the library only.
    await expect(
      page.getByTestId(`mixing-band-song-song-${songId}-edit`),
    ).toHaveCount(0)

    await page.getByTestId('mixing-band-add-sound-song').click()
    await page.getByTestId('mixing-band-song-name').fill('Hosanna jam')
    await page.getByTestId('mixing-band-song-key').fill('Mi minor')
    await page.getByTestId('mixing-band-song-tempo').fill('90')
    await page.getByTestId('mixing-band-song-save').click()
    const soundOnly = page.getByTestId('mixing-band-song-hosanna-jam')
    await expect(soundOnly).toContainText('Sound only')
    await expect(soundOnly).toContainText('Mi minor')
    await expect(soundOnly).toContainText('90 bpm')
    await expect(bandRow).toContainText('1 person · 2 songs')

    // Taken off at once, back with Undo.
    await page.getByTestId('mixing-band-song-hosanna-jam-remove').click()
    await expect(page.getByTestId('mixing-band-song-removed')).toBeVisible()
    await expect(soundOnly).toHaveCount(0)
    await page.getByTestId('mixing-band-song-undo').click()
    await expect(soundOnly).toContainText('Mi minor')
    await expect(page.getByTestId('mixing-band-song-removed')).toHaveCount(0)

    const band = (await tool<Band[]>(request, 'band_list')).find(
      (b) => b.name === bandName,
    )
    expect(band?.memberIds).toEqual([performer.id])
    expect(band?.songs.map((s) => s.songId)).toEqual(
      expect.arrayContaining([songId, null]),
    )
    expect(band?.songs).toHaveLength(2)
  })
  test('on a phone the list gives way to the one open, with 44 px targets', async ({
    page,
    request,
  }) => {
    const performer = await tool<Performer>(request, 'performer_set', {
      name: `Ioana ${RUN}`,
      role: 'lead-vocal',
    })
    made.performerIds.push(performer.id)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=settings&section=people')
    const header = page
      .getByTestId('mixing-setup-people')
      .getByTestId('page-header')
    const line = await header.locator('p').boundingBox()
    const add = await page.getByTestId('mixing-people-add').boundingBox()
    if (!line || !add) throw new Error('nothing drawn')
    expect(add.y).toBeGreaterThanOrEqual(line.y + line.height)
    expect(add.height).toBeGreaterThanOrEqual(44)

    const list = page.getByTestId('mixing-people-list')
    const row = list.getByTestId(`mixing-people-list-row-${performer.id}`)
    expect((await row.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await row.click()
    await expect(page.getByTestId('mixing-people-editor')).toBeVisible()
    await expect(list).toBeHidden()
    const editor = await page.getByTestId('mixing-people-editor').boundingBox()
    expect((editor?.x ?? 0) + (editor?.width ?? 0)).toBeLessThanOrEqual(390)
    await page.getByRole('button', { name: 'Back to the list' }).click()
    await expect(list).toBeVisible()
  })

  test('in Romanian people and bands show no English', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'ro')
    const performer = await tool<Performer>(request, 'performer_set', {
      name: `Ioana ${RUN}`,
      role: 'lead-vocal',
    })
    made.performerIds.push(performer.id)
    await page.goto('/mixing?view=settings&section=people')
    const section = page.getByTestId('mixing-setup-people')
    await expect(section).toContainText('Oameni și formații')
    await page.getByTestId(`mixing-people-list-row-${performer.id}`).click()
    await expect(page.getByTestId('mixing-people-editor')).toBeVisible()
    expect(await englishWordsIn(section)).toEqual([])
    await page.getByTestId('mixing-people-tab-bands').click()
    await page.getByTestId('mixing-band-add').click()
    expect(await englishWordsIn(section)).toEqual([])
  })
})
