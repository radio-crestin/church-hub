export type MediaKind = 'image' | 'video'

export interface MediaType {
  type: string
  extension: string
  kind: MediaKind
}

/**
 * The media types the app stores (background-media's own list). Nothing
 * else is ever signed for upload: no HTML, SVG or other type a browser
 * could run as a page.
 */
export const MEDIA_TYPES: readonly MediaType[] = [
  { type: 'image/jpeg', extension: 'jpg', kind: 'image' },
  { type: 'image/png', extension: 'png', kind: 'image' },
  { type: 'image/webp', extension: 'webp', kind: 'image' },
  { type: 'image/gif', extension: 'gif', kind: 'image' },
  { type: 'video/mp4', extension: 'mp4', kind: 'video' },
  { type: 'video/webm', extension: 'webm', kind: 'video' },
]

export function findMediaType(type: unknown): MediaType | null {
  return MEDIA_TYPES.find((candidate) => candidate.type === type) ?? null
}
