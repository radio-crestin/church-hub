/** One word of a line, with the chord played on it. */
export interface SharedSongWord {
  word: string
  chord?: string
  /** The letter of the word the chord starts on, when not the first */
  charIndex?: number
}

/**
 * A song shared by a link (the sync service's GET /sync/song-links/:id).
 * It names its church only by `churchMatch` (isOwnChurchSong); a service
 * not yet updated still sends `churchId`.
 */
export interface SharedSong {
  churchMatch?: string
  churchId?: string
  songUuid: string
  title: string
  author: string | null
  copyright: string | null
  keyLine: string | null
  slides: { label: string | null; lines: SharedSongWord[][] }[]
  /** Its church's slug once named: the page lives under the church's. */
  slug?: string | null
}

export type SharedSongResult =
  | { kind: 'found'; song: SharedSong }
  | { kind: 'notFound' }
  | { kind: 'offline' }

const BASE = import.meta.env.BASE_URL
/** `song/<id>`, or under the church's page: `<slug>/song/<id>`. */
const SONG_PATH = /^(?:([a-z0-9]+(?:-[a-z0-9]+)+)\/)?song\/([0-9a-f]{32})\/?$/

/** The link id (and the church's slug, in its newer form) of a song's link. */
export function sharedSongLink(pathname = window.location.pathname): {
  linkId: string
  slug: string | null
} | null {
  if (!pathname.startsWith(BASE)) return null
  const match = pathname.slice(BASE.length).match(SONG_PATH)
  return match ? { linkId: match[2] as string, slug: match[1] ?? null } : null
}

/**
 * The song behind a link, from the sync service the link names; the phone
 * app fetches it through its own HTTP client (relayFetch).
 */
export async function fetchSharedSong(
  serviceUrl: string,
  linkId: string,
  fetchFn: (url: string) => Promise<Response> = fetch,
): Promise<SharedSongResult> {
  try {
    const response = await fetchFn(
      `${serviceUrl.replace(/\/+$/, '')}/sync/song-links/${linkId}`,
    )
    if (response.status === 404) return { kind: 'notFound' }
    if (!response.ok) return { kind: 'offline' }
    return { kind: 'found', song: (await response.json()) as SharedSong }
  } catch {
    return { kind: 'offline' }
  }
}
