import { fetchJsonWithStatus } from '~/utils/fetcher'

/** The synced items an address can name by uuid. */
export type LinkedKind = 'songs' | 'schedules'

const LOOKUP: Record<LinkedKind, (uuid: string) => string> = {
  songs: (uuid) => `/api/song-links/by-uuid/${encodeURIComponent(uuid)}`,
  schedules: (uuid) => `/api/schedules/by-uuid/${encodeURIComponent(uuid)}`,
}

/** This database's id of the church's item with that uuid; null when it isn't here (yet). */
export async function findLocalId(
  kind: LinkedKind,
  uuid: string,
): Promise<number | null> {
  const { status, body } = await fetchJsonWithStatus<{
    data?: { songId?: number; scheduleId?: number }
    error?: string
  }>(LOOKUP[kind](uuid))
  if (status === 404) return null
  const id = body.data?.songId ?? body.data?.scheduleId
  if (id === undefined) {
    throw new Error(
      body.error ?? `Finding ${kind} ${uuid} failed (HTTP ${status})`,
    )
  }
  return id
}
