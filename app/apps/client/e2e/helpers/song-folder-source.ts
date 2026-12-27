import { type APIRequestContext, expect } from '@playwright/test'

import type { FakeS3 } from './fake-s3'

/**
 * A song source for specs: a shared folder (manifest.json plus one OpenSong
 * file per song) on the stand-in S3, added as a source from its link and
 * checked by the server's song updates, as the app does after start.
 */

export interface FolderSong {
  id: string
  title: string
  /** The song's OpenSong file (see openSongXml). */
  xml: string
}

export function openSongXml(title: string, lyrics: string[]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<song>
  <title>${title}</title>
  <lyrics>[V1]
${lyrics.map((line) => ` ${line}`).join('\n')}
</lyrics>
</song>`
}

/**
 * Puts the folder on the stand-in S3; a new checksum means new songs.
 *
 * Each song's file is named after the folder too: the library matches a
 * source's song by its file name, and the test servers keep their database
 * from run to run, so a song an interrupted run left behind as
 * `songs/a.opensong` would be every later run's song 'a' (already there,
 * never new). Specs give each run a folder of its own.
 */
export function publishSongFolder(
  s3: FakeS3,
  folder: string,
  name: string,
  songs: FolderSong[],
  checksum: string,
): string {
  const fileName = (song: FolderSong) =>
    `songs/${folder.replace(/[^A-Za-z0-9]+/g, '-')}-${song.id}.opensong`
  const manifest = {
    format: 'church-hub-song-bundle',
    version: 2,
    name,
    categoryName: name,
    checksum,
    updatedAt: new Date().toISOString(),
    songs: songs.map((song) => ({
      id: song.id,
      title: song.title,
      path: fileName(song),
      hash: `${song.id}-${checksum}`,
    })),
  }
  s3.objects.set(
    `${folder}/manifest.json`,
    Buffer.from(JSON.stringify(manifest)),
  )
  for (const song of songs) {
    s3.objects.set(`${folder}/${fileName(song)}`, Buffer.from(song.xml))
  }
  return `${s3.endpoint}${folder}/manifest.json`
}

export async function addLinkSource(
  request: APIRequestContext,
  url: string,
): Promise<string> {
  const added = await request.post('/api/song-sources', { data: { url } })
  expect(added.ok()).toBeTruthy()
  return (await added.json()).data.id as string
}

export async function setAutoUpdate(
  request: APIRequestContext,
  autoUpdate: boolean,
): Promise<void> {
  const res = await request.put('/api/song-sources/updates/settings', {
    data: { autoUpdate },
  })
  expect(res.ok()).toBeTruthy()
}

/** What a check found for one source (GET /api/song-sources/updates). */
export interface SourceCheck {
  newCount: number
  similarCount: number
  changedCount: number
  imported: number
  updated: number
}

/** Checks the source now (in the server's worker) and waits for the result. */
export async function checkSource(
  request: APIRequestContext,
  sourceId: string,
): Promise<SourceCheck> {
  const run = await request.post('/api/song-sources/updates/run', {
    data: { sourceIds: [sourceId] },
  })
  expect(run.status()).toBe(202)
  let source: SourceCheck | undefined
  await expect(async () => {
    const state = (
      await (await request.get('/api/song-sources/updates')).json()
    ).data
    expect(state.running).toBe(false)
    source = state.sources.find(
      (s: { sourceId: string }) => s.sourceId === sourceId,
    )
    expect(source).toBeTruthy()
  }).toPass({ intervals: [100], timeout: 60_000 })
  return source as SourceCheck
}

/**
 * Stops the song check that runs, or waits for, and waits until none runs.
 * A check started by a spec that then failed would otherwise go on after
 * its cleanup, and with auto-update on it imports the source's songs into a
 * fresh category the cleanup has already passed.
 */
export async function stopSongUpdates(request: APIRequestContext) {
  await request.post('/api/song-sources/updates/cancel')
  await expect(async () => {
    const state = (
      await (await request.get('/api/song-sources/updates')).json()
    ).data
    expect(state.running).toBe(false)
  }).toPass({ timeout: 30_000 })
}

/** Removes the link sources with these names, whether or not a spec kept their ids. */
export async function deleteLinkSourcesNamed(
  request: APIRequestContext,
  names: string[],
): Promise<void> {
  const sources = (await (await request.get('/api/song-sources')).json())
    .data as { id: string; origin: string; name: string }[]
  for (const { id, origin, name } of sources) {
    if (origin === 'link' && names.includes(name)) {
      await request.delete(`/api/song-sources/${id}`)
    }
  }
}

/**
 * Removes every notification, so a spec starts from none and leaves no
 * pop-up over the next spec's page.
 */
export async function clearNotifications(
  request: APIRequestContext,
): Promise<void> {
  const res = await request.get('/api/notifications')
  for (const { id } of (await res.json()).data as { id: string }[]) {
    await request.delete(`/api/notifications/${encodeURIComponent(id)}`)
  }
}

/**
 * Deletes the categories with these names, and with them their songs: a
 * source's songs land in a category named after it, which the spec must not
 * leave behind (leftovers shift every category's search priority). First in
 * an afterAll, so a later cleanup step that fails cannot skip it.
 */
export async function deleteCategoriesNamed(
  request: APIRequestContext,
  names: string[],
): Promise<void> {
  const res = await request.get('/api/categories')
  const categories = (await res.json()).data as { id: number; name: string }[]
  for (const { id, name } of categories) {
    if (names.includes(name)) await request.delete(`/api/categories/${id}`)
  }
}
