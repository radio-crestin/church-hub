import type { ChordMapping } from '~/features/songs/types'
import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { ChordVersion, SongChordVersions } from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

/** Sends a request; its `data`, or throws with the server's reason. */
async function request<T>(
  url: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const { status, body: json } = await fetchJsonWithStatus<ApiResponse<T>>(
    url,
    {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    },
  )
  if (json.data === undefined) {
    throw new Error(json.error ?? `${method} ${url} failed (HTTP ${status})`)
  }
  return json.data
}

export const getSongChordVersions = (songId: number) =>
  request<SongChordVersions>(`/api/songs/${songId}/chord-versions`)

export const createChordVersion = (
  songId: number,
  name: string,
  chordsBySlideId?: Record<string, ChordMapping[] | null>,
) =>
  request<ChordVersion>(`/api/songs/${songId}/chord-versions`, 'POST', {
    name,
    chordsBySlideId,
  })

export const chooseChordVersion = (
  songId: number,
  chordVersionId: number | null,
) =>
  request<{ chordVersionId: number | null }>(
    `/api/songs/${songId}/chord-choice`,
    'PUT',
    { chordVersionId },
  )

export const updateChordVersion = (
  id: number,
  changes: {
    name?: string
    chordsBySlideId?: Record<string, ChordMapping[] | null>
  },
) => request<ChordVersion>(`/api/chord-versions/${id}`, 'PATCH', changes)

export const deleteChordVersion = (id: number) =>
  request<{ id: number }>(`/api/chord-versions/${id}`, 'DELETE')

export const makeChordVersionDefault = (id: number) =>
  request<{ songId: number }>(`/api/chord-versions/${id}/make-default`, 'POST')
