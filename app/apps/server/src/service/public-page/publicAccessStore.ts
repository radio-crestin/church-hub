import { NO_PUBLIC_ACCESS, type PublicAccess } from './types'
import { getSetting, upsertSetting } from '../settings/settings'

/** This PC's choices for the Public user (it is the one that publishes). */
const ACCESS_KEY = 'public_access'
/** The share that publishes the public songs, while they are public. */
const SHARE_KEY = 'public_page_share_id'

const ids = (value: unknown): number[] =>
  Array.isArray(value)
    ? value.filter((id): id is number => Number.isInteger(id) && id > 0)
    : []

/** What the Public user may see, from what was saved (bad values: nothing). */
export function parsePublicAccess(value: unknown): PublicAccess {
  if (!value || typeof value !== 'object') return NO_PUBLIC_ACCESS
  const input = value as Record<string, unknown>
  const songs = input.songs as { categoryIds?: unknown } | null | undefined
  return {
    songs: songs
      ? {
          categoryIds:
            songs.categoryIds === null ? null : ids(songs.categoryIds),
        }
      : null,
    programIds: ids(input.programIds),
  }
}

export function getPublicAccess(): PublicAccess {
  const saved = getSetting('app_settings', ACCESS_KEY)?.value
  if (!saved) return NO_PUBLIC_ACCESS
  try {
    return parsePublicAccess(JSON.parse(saved))
  } catch {
    return NO_PUBLIC_ACCESS
  }
}

export function savePublicAccess(access: PublicAccess): void {
  upsertSetting('app_settings', {
    key: ACCESS_KEY,
    value: JSON.stringify(access),
  })
}

export function getPublicShareId(): number | null {
  const id = Number(getSetting('app_settings', SHARE_KEY)?.value)
  return Number.isInteger(id) && id > 0 ? id : null
}

export function setPublicShareId(id: number | null): void {
  upsertSetting('app_settings', {
    key: SHARE_KEY,
    value: id === null ? '' : String(id),
  })
}
