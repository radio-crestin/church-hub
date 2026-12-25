import { sha256Hex } from '../library/sha256Hex'

/** A secret page's token as it may be kept in a key or sent between replicas. */
export const hashOfToken = (token: string) => sha256Hex(new TextEncoder().encode(token))

/** Where the hub keeps a church's videos, in the service's private bucket. */
export const videoKeys = {
  /** The church's list, page link and storage request, sealed. */
  ofChurch: (churchId: string) => `church-videos/of-church/${churchId}.bin`,
  /** One video, by its public id, sealed. */
  byId: (videoId: string) => `church-videos/by-id/${videoId}.bin`,
  /** Whose a secret page is, by the hash of its token. */
  byPage: async (token: string) => `church-videos/by-page/${await hashOfToken(token)}.json`,
  /** The churches waiting for storage. */
  storageRequests: 'church-videos/storage-requests/',
  storageRequest: (churchId: string) => `church-videos/storage-requests/${churchId}.json`,
}

/** The hub's channels the open pages listen on. */
export const videoChannels = {
  video: (videoId: string) => `video:${videoId}`,
  page: (churchId: string) => `video-page:${churchId}`,
}
