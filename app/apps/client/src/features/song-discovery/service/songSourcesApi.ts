import type { ParsedOpenSong } from '@church-hub/song-formats'
import i18n from 'i18next'

import { getApiUrl } from '~/config'
import { fetcher } from '~/utils/fetcher'
import { getAuthHeaders } from '~/utils/getAuthHeaders'
import type { SongBundleFile, SongSource } from '../providers/types'
import type { DiscoveryMatchResult } from '../types'

interface ApiResponse<T> {
  data?: T
  error?: string
}

async function call<T>(
  url: string,
  init?: RequestInit & { timeout?: number },
): Promise<T> {
  const response = await fetcher<ApiResponse<T>>(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  })
  if (response.error) throw new Error(songSourceErrorText(response.error))
  return response.data as T
}

/** Every song source the server knows, built-in first. */
export const getSongSources = () => call<SongSource[]>('/api/song-sources')

/** A shared folder's OpenSong files, read by the server. */
export const getSourceSongs = (sourceId: string) =>
  call<SongBundleFile[]>(
    `/api/song-sources/${encodeURIComponent(sourceId)}/songs`,
    // A first read of a large shared folder downloads every song.
    { timeout: 5 * 60_000 },
  )

/** What changes when a source's songs do ('' when it offers nothing). */
export const getSourceChecksum = async (sourceId: string) =>
  (
    await call<{ checksum: string }>(
      `/api/song-sources/${encodeURIComponent(sourceId)}/checksum`,
    )
  ).checksum

/**
 * A song file source's archive, downloaded through the server, reporting
 * bytes received as they arrive.
 */
export async function downloadSourceArchive(
  sourceId: string,
  onProgress?: (received: number, total: number | null) => void,
): Promise<Uint8Array> {
  const response = await fetch(
    `${getApiUrl()}/api/song-sources/${encodeURIComponent(sourceId)}/archive`,
    { credentials: 'include', headers: getAuthHeaders() },
  )
  if (!response.ok || !response.body) {
    throw new Error(
      i18n.t('songDiscovery:source.downloadFailed', {
        status: response.status,
      }),
    )
  }
  const total = Number(response.headers.get('content-length')) || null
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    chunks.push(r.value)
    received += r.value.length
    onProgress?.(received, total)
  }
  const bytes = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

/** Adds a source from someone's shared link. */
export const addLinkSource = (url: string) =>
  call<SongSource>('/api/song-sources', {
    method: 'POST',
    body: JSON.stringify({ url }),
  })

/** Removes a source added from a link. */
export const deleteLinkSource = (sourceId: string) =>
  call<SongSource[]>(`/api/song-sources/${encodeURIComponent(sourceId)}`, {
    method: 'DELETE',
  })

/** What the list shows of a song the library lacks (the server's last check). */
export interface LackingSongSummary {
  id: string
  title: string
  hymnNumber: string | null
  book: string | null
  theme: string | null
  verdict: 'new' | 'similar'
}

/** The songs a source has that the library lacks (the server's last check). */
export const getLackingSongs = (sourceId: string) =>
  call<LackingSongSummary[]>(
    `/api/song-sources/${encodeURIComponent(sourceId)}/lacking`,
  )

/** Songs the server gives in full at once. */
export const LACKING_SONGS_PER_READ = 500

/** Some of a source's lacking songs in full, with their lyrics. */
export const readLackingSongs = (sourceId: string, ids: string[]) =>
  call<
    {
      id: string
      sourceFilename: string | null
      parsed: ParsedOpenSong
      similar: DiscoveryMatchResult['similar']
    }[]
  >(`/api/song-sources/${encodeURIComponent(sourceId)}/lacking`, {
    method: 'POST',
    body: JSON.stringify({ ids }),
  })

/** A library song a source changed, with both versions (the server's last check). */
export interface ChangedSong {
  songId: number
  /** The library song as it is now: title and slides (HTML). */
  library: { title: string; slides: string[] }
  /** The source's newer version. */
  song: { id: string; sourceFilename: string | null; parsed: ParsedOpenSong }
  /** Changed here since the source gave it: never updated on its own. */
  edited: boolean
}

/** The library songs a source changed, waiting for the user's choice. */
export const getChangedSongs = (sourceId: string) =>
  call<ChangedSong[]>(
    `/api/song-sources/${encodeURIComponent(sourceId)}/changed`,
  )

/** A shared library a church listed in the public catalog. */
export interface CatalogLibrary {
  sourceId: string
  name: string
  publisher: string
  songCount: number
  updatedAt: string
  /** What to add as a song source. */
  manifestUrl: string
}

/** The shared libraries in the public catalog. */
export const getLibraryCatalog = () =>
  call<CatalogLibrary[]>('/api/song-sources/catalog')

/** Translate known server responses without changing the API or third-party errors. */
export function songSourceErrorText(message: string): string {
  switch (message) {
    case 'Choose at least one category or song':
      return i18n.t('songDiscovery:serverErrors.choose')
    case 'Share not found':
    case 'Nothing is shared':
    case 'Publication not found':
      return i18n.t('songDiscovery:serverErrors.missing')
    case 'The song sources are being checked':
      return i18n.t('songDiscovery:serverErrors.checking')
    case 'No S3 storage is configured':
      return i18n.t('songDiscovery:serverErrors.storage')
    case 'The library changed meanwhile':
      return i18n.t('songDiscovery:serverErrors.changed')
    case 'The link is not a valid URL':
    case 'url is required':
      return i18n.t('songDiscovery:serverErrors.link')
    case 'The link is not a Church Hub song source':
      return i18n.t('songDiscovery:serverErrors.invalid')
    case 'This song source needs a newer Church Hub':
      return i18n.t('songDiscovery:serverErrors.newer')
    case 'The link must not contain a user name or password':
      return i18n.t('songDiscovery:serverErrors.credentials')
    case 'The link must start with https://':
      return i18n.t('songDiscovery:serverErrors.https')
    case 'The song file has no manifest.json':
      return i18n.t('songDiscovery:serverErrors.archive')
    case 'cloud_sync_off':
      return i18n.t('songDiscovery:serverErrors.cloud')
    default:
      return message
  }
}
