import { asc, eq } from 'drizzle-orm'

import type { ExportSongsNews, ExportSongsTask } from './types'
import { getDatabase } from '../../../db'
import { songs } from '../../../db/schema'
import type { HeavyJob } from '../../heavy-work/types'
import { generateExpandedPresentationOrder } from '../../presentation/expand-song-slides'
import { getAllCategories } from '../categories'
import { getSlidesBySongIds } from '../song-slides'
import { toSong } from '../songs'
import { getTagsBySongIds } from '../tags'
import type { SongWithSlides } from '../types'

/** Songs read and handed over at a time. */
const PAGE_SIZE = 500

/**
 * The library's songs (or a category's), by title, with their slides as
 * stored, handed over as JSON a page at a time.
 */
export const exportSongsJob: HeavyJob<ExportSongsTask, null> = async (
  { categoryId },
  work,
) => {
  const tell = (news: ExportSongsNews) => work.tell(news)
  tell({ type: 'start' })
  const all = getDatabase()
    .select()
    .from(songs)
    .where(categoryId === null ? undefined : eq(songs.categoryId, categoryId))
    .orderBy(asc(songs.title))
    .all()
  const categories = new Map(getAllCategories().map((c) => [c.id, c]))

  for (let from = 0; from < all.length; from += PAGE_SIZE) {
    const records = all.slice(from, from + PAGE_SIZE)
    const ids = records.map((record) => record.id)
    const slidesBySong = getSlidesBySongIds(ids)
    const tagsBySong = getTagsBySongIds(ids)
    const page = records.map((record): SongWithSlides => {
      const song = toSong(record)
      const slides = slidesBySong.get(song.id) ?? []
      return {
        ...song,
        presentationOrder:
          generateExpandedPresentationOrder(slides) || song.presentationOrder,
        slides,
        category: categories.get(song.categoryId ?? -1) ?? null,
        tags: tagsBySong.get(song.id) ?? [],
      }
    })
    tell({ type: 'songs', json: Buffer.from(JSON.stringify(page)) })
    await work.rest()
  }
  return null
}
