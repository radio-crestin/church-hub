import { fetcher, fetchJsonWithStatus } from '~/utils/fetcher'
import { HEAVY_JOB_TIMEOUT_MS } from '~/utils/heavyJobTimeout'
import type {
  AISearchResponse,
  Song,
  SongSearchResult,
  SongWithSlides,
  UpsertSongInput,
} from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

export interface PaginatedSongsResult {
  songs: Song[]
  total: number
  hasMore: boolean
}

export type SongSortBy =
  | 'lastPlayed'
  | 'mostPlayed'
  | 'title'
  | 'newest'
  | 'oldest'

export interface SongFilters {
  categoryIds?: number[]
  tagIds?: number[]
  presentedOnly?: boolean
  inSchedulesOnly?: boolean
  hasKeyLine?: boolean
  uncategorizedOnly?: boolean
  sortBy?: SongSortBy
}

export async function getSongsPaginated(
  limit: number,
  offset: number,
  filters?: SongFilters,
  signal?: AbortSignal,
): Promise<PaginatedSongsResult> {
  const params = new URLSearchParams()
  params.set('limit', String(limit))
  params.set('offset', String(offset))
  if (filters?.categoryIds && filters.categoryIds.length > 0) {
    params.set('categoryIds', filters.categoryIds.join(','))
  }
  if (filters?.tagIds && filters.tagIds.length > 0) {
    params.set('tagIds', filters.tagIds.join(','))
  }
  if (filters?.presentedOnly) {
    params.set('presentedOnly', 'true')
  }
  if (filters?.inSchedulesOnly) {
    params.set('inSchedulesOnly', 'true')
  }
  if (filters?.hasKeyLine) {
    params.set('hasKeyLine', 'true')
  }
  if (filters?.uncategorizedOnly) {
    params.set('uncategorizedOnly', 'true')
  }
  if (filters?.sortBy) {
    params.set('sortBy', filters.sortBy)
  }
  const response = await fetcher<ApiResponse<PaginatedSongsResult>>(
    `/api/songs?${params.toString()}`,
    { signal, cache: 'no-store' },
  )
  return response.data ?? { songs: [], total: 0, hasMore: false }
}

/**
 * The song, or null only when the server says it has no such song (404). Any
 * other failure throws, so it is never mistaken for a deleted song (T-096).
 */
export async function getSongById(id: number): Promise<SongWithSlides | null> {
  const { status, body } = await fetchJsonWithStatus<
    ApiResponse<SongWithSlides>
  >(`/api/songs/${id}`)
  if (status === 404) return null
  if (!body.data) {
    throw new Error(body.error ?? `Loading song ${id} failed (HTTP ${status})`)
  }
  return body.data
}

export interface UpsertSongResult {
  success: boolean
  data?: SongWithSlides
  error?: string
}

export async function upsertSong(
  input: UpsertSongInput,
): Promise<UpsertSongResult> {
  const response = await fetcher<ApiResponse<SongWithSlides>>('/api/songs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })

  if (response.error) {
    return { success: false, error: response.error }
  }

  return { success: true, data: response.data }
}

export async function deleteSong(id: number): Promise<boolean> {
  const response = await fetcher<ApiResponse<{ success: boolean }>>(
    `/api/songs/${id}`,
    {
      method: 'DELETE',
    },
  )
  return response.data?.success ?? false
}

export async function resetSongPresentationCount(
  id: number,
): Promise<SongWithSlides | null> {
  const response = await fetcher<ApiResponse<SongWithSlides>>(
    `/api/songs/${id}/reset-presentation-count`,
    {
      method: 'POST',
    },
  )
  return response.data ?? null
}

export async function searchSongs(
  query: string,
  categoryIds?: number[],
  signal?: AbortSignal,
  filters?: {
    presentedOnly?: boolean
    inSchedulesOnly?: boolean
    hasKeyLine?: boolean
    tagIds?: number[]
  },
): Promise<SongSearchResult[]> {
  const params = new URLSearchParams()
  params.set('q', query)
  if (categoryIds && categoryIds.length > 0) {
    params.set('categoryIds', categoryIds.join(','))
  }
  if (filters?.presentedOnly) params.set('presentedOnly', 'true')
  if (filters?.inSchedulesOnly) params.set('inSchedulesOnly', 'true')
  if (filters?.hasKeyLine) params.set('hasKeyLine', 'true')
  if (filters?.tagIds && filters.tagIds.length > 0) {
    params.set('tagIds', filters.tagIds.join(','))
  }
  const response = await fetcher<ApiResponse<SongSearchResult[]>>(
    `/api/songs/search?${params.toString()}`,
    { signal, cache: 'no-store' },
  )
  return response.data ?? []
}

export async function rebuildSearchIndex(): Promise<{
  success: boolean
  duration?: number
  error?: string
}> {
  const response = await fetcher<
    ApiResponse<{ success: boolean; duration: number }>
  >('/api/songs/search/rebuild', {
    method: 'POST',
    timeout: HEAVY_JOB_TIMEOUT_MS,
  })

  if (response.error) {
    return { success: false, error: response.error }
  }

  return {
    success: response.data?.success ?? false,
    duration: response.data?.duration,
  }
}

export async function aiSearchSongs(
  query: string,
  categoryIds?: number[],
  signal?: AbortSignal,
): Promise<AISearchResponse> {
  const response = await fetcher<ApiResponse<AISearchResponse>>(
    '/api/songs/ai-search',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, categoryIds }),
      signal,
    },
  )
  return (
    response.data ?? {
      results: [],
      termsUsed: [],
      totalCandidates: 0,
      processingTimeMs: 0,
    }
  )
}
