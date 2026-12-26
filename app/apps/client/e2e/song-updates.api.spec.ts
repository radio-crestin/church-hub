import { type APIRequestContext, expect, test } from '@playwright/test'

import { FakeS3 } from './helpers/fake-s3'
import { shownSlide } from './helpers/presented-song'
import { signedInUser } from './helpers/signed-in-user'
import {
  addLinkSource,
  checkSource,
  clearNotifications,
  deleteCategoriesNamed,
  type FolderSong,
  openSongXml,
  publishSongFolder,
  setAutoUpdate,
  stopSongUpdates,
} from './helpers/song-folder-source'

/**
 * Song updates: the server checks the song sources in a process of its own
 * and, when syncing without approval (the default), adds the songs that are new
 * to the library and updates those nobody edited by hand. A song the library
 * has under another title is left for review. With syncing without approval
 * off, the songs wait until the user syncs them (who may only add songs, not
 * edit them, syncs the new ones); removing the source removes
 * them from the "waiting for your approval" notification too.
 */

// Letters only: titles lose their digits on the way in.
const tag = String(Date.now()).replace(/\d/g, (d) => 'abcdefghij'[Number(d)])
const categoryName = `E2E Updates ${tag}`
const folder = `/updates/${tag}`

const song = (id: string, title: string, lyrics: string): FolderSong => ({
  id,
  title,
  xml: openSongXml(title, [lyrics]),
})

async function songsTitled(request: APIRequestContext, title: string) {
  const res = await request.get(
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  return ((await res.json()).data as { id: number; title: string }[]).filter(
    (hit) => hit.title === title,
  )
}

async function lyricsOf(request: APIRequestContext, title: string) {
  const [hit] = await songsTitled(request, title)
  const res = await request.get(`/api/songs/${hit.id}`)
  return ((await res.json()).data.slides as { content: string }[])
    .map((slide) => slide.content)
    .join('')
}

test.describe('Song updates', () => {
  // Five checks of a source, 5 to 15 s each on the suite's library.
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  const s3 = new FakeS3()
  let sourceId = ''
  let sourceUrl = ''
  const libraryIds: number[] = []
  const fresh = [
    song('a', `Cantare noua ${tag} unu`, `${tag} zori de lumina peste vale`),
    song('b', `Cantare noua ${tag} doi`, `${tag} rauri curg spre marea larga`),
  ]
  const knownLyrics = `${tag} harul Tau ma poarta zi de zi pe drumul vietii mele`
  // The library has this one under a shorter title.
  const known = song('c', `Harul Tau ma poarta ${tag}`, knownLyrics)
  const third = song(
    'd',
    `Cantare noua ${tag} trei`,
    `${tag} stele mici aprinse`,
  )
  const thirdNewer = song(third.id, third.title, `${tag} stele mari aprinse`)
  const fourth = song(
    'e',
    `Cantare noua ${tag} patru`,
    `${tag} brazi inalti sub zapada`,
  )

  /** Syncs what waits for approval as `api`, and says what it did for the source. */
  const syncWaiting = async (api: APIRequestContext) => {
    const sync = await api.post('/api/song-sources/updates/sync')
    expect(sync.ok()).toBeTruthy()
    return (await sync.json()).data.sources.find(
      (s: { sourceId: string }) => s.sourceId === sourceId,
    )
  }

  test.beforeAll(async ({ request }) => {
    await s3.start()
    const library = await request.post('/api/songs', {
      data: {
        title: `Harul Tau ${tag}`,
        // A version of the source's song (one word more): similar, not the
        // same lyrics, which would make it the same song (T-176).
        slides: [{ content: `<p>${knownLyrics} mereu</p>`, sortOrder: 0 }],
      },
    })
    libraryIds.push((await library.json()).data.id)
    sourceUrl = publishSongFolder(
      s3,
      folder,
      categoryName,
      [...fresh, known],
      'one',
    )
    sourceId = await addLinkSource(request, sourceUrl)
  })

  test.afterAll(async ({ request }) => {
    // A check cut off by a failure would otherwise go on after the cleanup and
    // import the source's songs into a category nobody removes.
    await stopSongUpdates(request)
    await request.post('/api/presentation/clear-temporary')
    await deleteCategoriesNamed(request, [categoryName, `${categoryName} B`])
    await setAutoUpdate(request, true)
    if (sourceId) await request.delete(`/api/song-sources/${sourceId}`)
    for (const { title } of [...fresh, known, third, fourth]) {
      for (const hit of await songsTitled(request, title)) {
        await request.delete(`/api/songs/${hit.id}`)
      }
    }
    for (const id of libraryIds) await request.delete(`/api/songs/${id}`)
    await clearNotifications(request)
    await s3.stop()
  })

  test('a source adds new songs, waits for approval when asked, never replaces a hand edit', async ({
    request,
    playwright,
    baseURL,
  }) => {
    await test.step('adds the new songs on its own and leaves a known one for review', async () => {
      const state = (
        await (await request.get('/api/song-sources/updates')).json()
      ).data
      expect(state.autoUpdate).toBe(true)

      // Each song's file is asked for again when its connection was closed.
      for (const path of s3.objects.keys()) {
        if (path.endsWith('.opensong')) s3.closedOnce.add(path)
      }
      const result = await checkSource(request, sourceId)
      expect([...s3.closedOnce]).toEqual([])
      expect(result).toMatchObject({
        imported: 2,
        newCount: 0,
        similarCount: 1,
      })
      for (const { title } of fresh) {
        expect(await songsTitled(request, title)).toHaveLength(1)
      }
      expect(await songsTitled(request, known.title)).toHaveLength(0)

      // Song discovery gets the one left at once, with its verdict.
      const lacking = (
        await (
          await request.get(`/api/song-sources/${sourceId}/lacking`)
        ).json()
      ).data as { title: string; verdict: string }[]
      expect(lacking.map((s) => [s.title, s.verdict])).toEqual([
        [known.title, 'similar'],
      ])
    })

    await test.step('a song the check added is a possible version at once, with no restart', async () => {
      // The check ran in a worker: the server's own index must hear of it.
      const [added] = await songsTitled(request, fresh[0].title)
      // Its lyrics with one word more, under a title sharing none of its words.
      const res = await request.post('/api/songs', {
        data: {
          title: 'Rasarit in vale',
          slides: [
            {
              content: `<p>${tag} zori de lumina peste vale mereu</p>`,
              sortOrder: 0,
            },
          ],
        },
      })
      const versionId = (await res.json()).data.id as number
      libraryIds.push(versionId)
      const similar = (
        await (await request.get(`/api/songs/${versionId}/similar`)).json()
      ).data as { songId: number }[]
      expect(similar.map((s) => s.songId)).toContain(added?.id)
    })

    await test.step('with syncing without approval off, new songs wait until synced', async () => {
      await setAutoUpdate(request, false)
      publishSongFolder(
        s3,
        folder,
        categoryName,
        [...fresh, known, third],
        'two',
      )
      const result = await checkSource(request, sourceId)
      expect(result).toMatchObject({
        imported: 0,
        newCount: 1,
        similarCount: 1,
      })
      expect(await songsTitled(request, third.title)).toHaveLength(0)

      expect(await syncWaiting(request)).toMatchObject({
        newCount: 0,
        imported: 1,
      })
      expect(await songsTitled(request, third.title)).toHaveLength(1)
      // The one the library has under another title still waits for review.
      expect(await songsTitled(request, known.title)).toHaveLength(0)
    })

    await test.step('who may only add songs brings in the new ones, and changes none through a source', async () => {
      publishSongFolder(
        s3,
        folder,
        categoryName,
        [...fresh, known, thirdNewer, fourth],
        'two, corrected',
      )
      expect(await checkSource(request, sourceId)).toMatchObject({
        newCount: 1,
        changedCount: 1,
      })
      const token = await signedInUser(request, baseURL as string, [
        'songs.view',
        'songs.create',
      ])
      const adder = await playwright.request.newContext({
        baseURL,
        storageState: { cookies: [], origins: [] },
        extraHTTPHeaders: { cookie: `user_auth=${token}` },
      })
      try {
        expect(await syncWaiting(adder)).toMatchObject({
          newCount: 0,
          imported: 1,
          changedCount: 1,
          updated: 0,
        })
        expect(await songsTitled(request, fourth.title)).toHaveLength(1)
        expect(await lyricsOf(request, third.title)).toContain('stele mici')

        // A source of its own could change songs, and take this one's place.
        const added = await adder.post('/api/song-sources', {
          data: { url: sourceUrl },
        })
        expect(added.status()).toBe(403)
        const removed = await adder.delete(`/api/song-sources/${sourceId}`)
        expect(removed.status()).toBe(403)
      } finally {
        await adder.dispose()
      }

      expect(await syncWaiting(request)).toMatchObject({
        changedCount: 0,
        updated: 1,
      })
      expect(await lyricsOf(request, third.title)).toContain('stele mari')
    })

    await test.step('brings the songs nobody edited up to date, never one edited by hand', async () => {
      await setAutoUpdate(request, true)
      const [kept, edited] = fresh
      const [editedSong] = await songsTitled(request, edited.title)
      // An edit in the app marks the song as edited by hand.
      const edit = await request.post('/api/songs', {
        data: {
          id: editedSong.id,
          title: edited.title,
          slides: [{ content: '<p>versurile noastre</p>', sortOrder: 0 }],
        },
      })
      expect(edit.ok()).toBeTruthy()

      const newer = (s: FolderSong, lyrics: string) =>
        song(s.id, s.title, lyrics)
      publishSongFolder(
        s3,
        folder,
        categoryName,
        [
          newer(kept, `${tag} zori noi de lumina peste vale`),
          newer(edited, `${tag} alte versuri de la sursa`),
          known,
          thirdNewer,
        ],
        'three',
      )
      // On the screens as the source changes it.
      const [shown] = await songsTitled(request, kept.title)
      await request.post('/api/presentation/temporary-song', {
        data: { songId: shown.id, slideIndex: 0 },
      })
      expect(await shownSlide(request)).toContain('zori de lumina')
      const result = (await checkSource(request, sourceId)) as {
        updated?: number
      }
      expect(result.updated).toBe(1)
      await expect
        .poll(() => shownSlide(request))
        .toContain('zori noi de lumina')

      expect(await lyricsOf(request, kept.title)).toContain(
        'zori noi de lumina',
      )
      expect(await lyricsOf(request, edited.title)).toContain(
        'versurile noastre',
      )
    })

    await test.step('deleting the source drops its songs waiting for approval', async () => {
      const pending = async () =>
        (
          (await (await request.get('/api/notifications')).json()).data as {
            kind: string
          }[]
        ).filter((n) => n.kind === 'songs-pending')
      await setAutoUpdate(request, false)
      await clearNotifications(request)
      const waiting = song(
        'f',
        `Cantare de aprobat ${tag}`,
        `${tag} pasii nostri spre lumina`,
      )
      publishSongFolder(
        s3,
        folder,
        categoryName,
        [known, thirdNewer, waiting],
        'four',
      )
      await checkSource(request, sourceId)
      await expect.poll(async () => (await pending()).length).toBe(1)
      await request.delete(`/api/song-sources/${sourceId}`)
      sourceId = ''
      expect(await pending()).toHaveLength(0)
    })
  })
})
