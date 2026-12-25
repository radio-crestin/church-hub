import { fetcher } from '~/utils/fetcher'
import type { ListedVideo } from '../types'

/** A video as its church manages it: with its addresses. */
export interface ChurchVideo extends ListedVideo {
  watchUrl: string
  embedUrl: string
}

/** The church asked Church Hub for storage. */
export interface StorageRequest {
  contact: string
  note: string
  requestedAt: number
  /** When Church Hub prepared it; null while it waits. */
  doneAt: number | null
}

/** Mirrors the server's `ChurchVideos` (service/church-videos/types.ts). */
export interface ChurchVideos {
  /** Newest first, a few at once. */
  videos: ChurchVideo[]
  /** Older ones follow. */
  hasOlder: boolean
  /** The secret page's link; null while it is off. */
  page: { url: string; createdAt: number } | null
  storageRequest: StorageRequest | null
}

const VIDEOS = '/api/church-videos'

/** The server's answer; its error code as the Error's message (videoErrorText). */
async function call<T>(url: string, method = 'GET', body?: unknown) {
  const answer = await fetcher<{ data?: T; error?: string }>(url, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
  if (answer.error) throw new Error(answer.error)
  return answer.data as T
}

/** The newest videos, or the next ones before a time. */
export const getChurchVideos = (before?: number) =>
  call<ChurchVideos>(
    before === undefined ? VIDEOS : `${VIDEOS}?before=${before}`,
  )

export const removeChurchVideo = (id: string) =>
  call<null>(`${VIDEOS}/${id}`, 'DELETE')

/** A new secret link; the one before stops working. */
export const renewSecretPage = () =>
  call<NonNullable<ChurchVideos['page']>>(`${VIDEOS}/page`, 'POST')

export const turnOffSecretPage = () => call<null>(`${VIDEOS}/page`, 'DELETE')

export const requestStorage = (input: { contact: string; note: string }) =>
  call<StorageRequest>(`${VIDEOS}/storage-request`, 'POST', input)
