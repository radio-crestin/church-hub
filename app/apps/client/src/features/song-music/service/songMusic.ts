import { fetcher } from '~/utils/fetcher'
import type { FileTiming, SongMusicFile, SongSuggestion } from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

/** Making a long MIDI file's sound the first time takes a while. */
const PLAY_TIMEOUT_MS = 120_000

async function request<T>(
  url: string,
  options?: Parameters<typeof fetcher>[1],
): Promise<T> {
  const response = await fetcher<ApiResponse<T>>(url, options)
  if (response.error || response.data === undefined) {
    throw new Error(response.error ?? 'No answer')
  }
  return response.data
}

const json = (method: string, body: unknown) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

const timingUrl = (fileId: number) => `/api/music/files/${fileId}/timing`

/** The songs Church Hub thinks the files without one play. */
export function getSongSuggestions(): Promise<SongSuggestion[]> {
  return request('/api/music/song-suggestions')
}

/** Confirms which song each file plays, in place of the one it had. */
export function linkSongs(
  links: { fileId: number; songId: number }[],
): Promise<{ linked: number }> {
  return request('/api/music/song-links', json('POST', { links }))
}

/** The file doesn't play this song: unlinks it, and it is never suggested again. */
export function unlinkSong(fileId: number, songId: number): Promise<unknown> {
  return request(`/api/music/files/${fileId}/songs/${songId}`, {
    method: 'DELETE',
  })
}

/** A song's music files, the suggested ones too. */
export function getSongMusic(songId: number): Promise<SongMusicFile[]> {
  return request(`/api/songs/${songId}/music`)
}

/** A linked file's slides and times; `repeats` tries another number of them. */
export function getFileTiming(
  fileId: number,
  repeats?: number,
): Promise<FileTiming> {
  const query = repeats === undefined ? '' : `?repeats=${repeats}`
  return request(`${timingUrl(fileId)}${query}`)
}

/** Saves the times set by ear; null goes back to the ones Church Hub finds. */
export function setFileTiming(
  fileId: number,
  timing: { verseTimes: number[] | null; repeats: number | null },
): Promise<FileTiming> {
  return request(timingUrl(fileId), json('PUT', timing))
}

/**
 * Plays the file from a second on, to set its times; false without sound,
 * null when it was stopped before it began.
 */
export async function playFileTiming(
  fileId: number,
  repeats: number,
  fromSeconds: number,
): Promise<boolean | null> {
  const { audible, stopped } = await request<{
    audible: boolean
    stopped: boolean
  }>(`${timingUrl(fileId)}/play`, {
    ...json('POST', { repeats, fromSeconds }),
    timeout: PLAY_TIMEOUT_MS,
  })
  return stopped ? null : audible
}

export function stopFileTiming(fileId: number): Promise<unknown> {
  return request(`${timingUrl(fileId)}/stop`, { method: 'POST' })
}
