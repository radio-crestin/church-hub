import { hubVideosRequest } from './hubVideosRequest'
import type { HubVideos, StorageRequest } from './types'
import { videoPageUrlOf } from './videoUrls'

/** Takes a video off the hub: its address and embeds stop; its files stay in the church's storage. */
export async function removeChurchVideo(id: string): Promise<void> {
  await hubVideosRequest('DELETE', `/videos/${encodeURIComponent(id)}`)
}

/** A new link for the secret page (its first, or in place of the one before, which stops). */
export async function renewVideoPage(): Promise<{
  url: string
  createdAt: number
}> {
  const { identity, body } = await hubVideosRequest<{
    page: NonNullable<HubVideos['page']>
  }>('POST', '/video-page')
  const { token, createdAt } = body.page
  return { url: videoPageUrlOf(token, identity.serviceUrl), createdAt }
}

/** Turns the secret page off: its link stops at once. */
export async function turnOffVideoPage(): Promise<void> {
  await hubVideosRequest('DELETE', '/video-page')
}

/** Asks Church Hub for storage, for a church without its own. */
export async function requestVideoStorage(input: {
  contact: string
  note: string
}): Promise<StorageRequest> {
  const { body } = await hubVideosRequest<{ storageRequest: StorageRequest }>(
    'POST',
    '/storage-request',
    input,
  )
  return body.storageRequest
}
