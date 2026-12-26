import type { APIRequestContext } from '@playwright/test'

import { inventedLyrics, inventedTitle } from './invented-songs'
import type { FakeS3 } from '../fake-s3'
import {
  addLinkSource,
  openSongXml,
  publishSongFolder,
} from '../song-folder-source'

/** Puts songs of `round` on a stand-in song source, followed by the church: the source's id. */
export async function publishInventedSongs(
  api: APIRequestContext,
  s3: FakeS3,
  round: string,
  count: number,
): Promise<string> {
  const songs = Array.from({ length: count }, (_, i) => ({
    id: String(i),
    title: inventedTitle(round, i),
    xml: openSongXml(inventedTitle(round, i), inventedLyrics(round, i)),
  }))
  const path = `/e2e-heavy/${round.replaceAll(' ', '-')}`
  return addLinkSource(api, publishSongFolder(s3, path, round, songs, path))
}
