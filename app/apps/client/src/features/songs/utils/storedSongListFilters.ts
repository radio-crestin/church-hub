import type { SongFilters, SongSortBy } from '../service'

/** Where the songs list keeps its filters and sort on this device. */
export const SONG_LIST_STORAGE_KEYS = {
  categories: 'songList.categoryFilter',
  tags: 'songList.tagFilter',
  presentedOnly: 'songList.presentedOnly',
  inSchedulesOnly: 'songList.inSchedulesOnly',
  hasKeyLine: 'songList.hasKeyLine',
  bookmarkedOnly: 'songList.bookmarkedOnly',
  sortBy: 'songList.sortBy',
} as const

const SORTS: SongSortBy[] = [
  'lastPlayed',
  'mostPlayed',
  'title',
  'newest',
  'oldest',
]

export function readStoredIds(key: string): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(parsed)
      ? parsed.filter((id): id is number => typeof id === 'number')
      : []
  } catch {
    return []
  }
}

export function readStoredFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true'
  } catch {
    return false
  }
}

export function readStoredSortBy(): SongSortBy | undefined {
  try {
    const stored = localStorage.getItem(SONG_LIST_STORAGE_KEYS.sortBy)
    return SORTS.find((sort) => sort === stored)
  } catch {
    return undefined
  }
}

/** The filters the songs list opens with, as its list query is keyed. */
export function storedSongListFilters(): SongFilters {
  const categoryIds = readStoredIds(SONG_LIST_STORAGE_KEYS.categories)
  const tagIds = readStoredIds(SONG_LIST_STORAGE_KEYS.tags)
  return {
    categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
    tagIds: tagIds.length > 0 ? tagIds : undefined,
    presentedOnly:
      readStoredFlag(SONG_LIST_STORAGE_KEYS.presentedOnly) || undefined,
    inSchedulesOnly:
      readStoredFlag(SONG_LIST_STORAGE_KEYS.inSchedulesOnly) || undefined,
    hasKeyLine: readStoredFlag(SONG_LIST_STORAGE_KEYS.hasKeyLine) || undefined,
    sortBy: readStoredSortBy(),
  }
}
