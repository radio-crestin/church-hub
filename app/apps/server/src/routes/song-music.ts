import { SONG_MUSIC_PERMISSIONS } from './song-music-permissions'
import {
  type CheckPermission,
  checkRoutePermission,
} from '../middleware/route-permissions'
import type { RequestContext } from '../middleware/types'
import { getFileById, type MusicFile } from '../service/music'
import { refreshQueueState } from '../service/music-player'
import {
  getMusicTiming,
  getSongMusic,
  getSongMusicLink,
  getSongSuggestions,
  getTimedSlides,
  linkSongMusic,
  playMusicPreview,
  rejectSongMusic,
  setLinkTiming,
  stopMusicPreview,
} from '../service/song-music'
import {
  getSongShow,
  showPlayerSong,
  stopPlayerSong,
} from '../service/song-show'
import { getSongById } from '../service/songs'

type HandleCors = (req: Request, res: Response) => Response

const SONG_MUSIC_PATH =
  /^\/api\/(songs\/\d+\/music|music\/(song-(suggestions|links|show(\/\w+)?)|files\/\d+\/(songs\/\d+|timing(\/\w+)?)))$/
/** More passes than any hymn has verses. */
const MOST_REPEATS = 20

/**
 * The music of songs (service/song-music) and the player's song on the
 * screens (service/song-show):
 * - GET    /api/music/song-suggestions            the song each file may play
 * - POST   /api/music/song-links                  { links: [{ fileId, songId }] }
 * - DELETE /api/music/files/:id/songs/:songId     it doesn't play that song
 * - GET    /api/songs/:id/music                   a song's files
 * - GET    /api/music/files/:id/timing?repeats=   when each slide starts
 * - PUT    /api/music/files/:id/timing            { verseTimes, repeats }
 * - POST   /api/music/files/:id/timing/play       { repeats, fromSeconds }
 * - POST   /api/music/files/:id/timing/stop
 * - GET    /api/music/song-show
 * - POST   /api/music/song-show/show | stop
 */
export async function handleSongMusicRoutes(
  req: Request,
  url: URL,
  handleCors: HandleCors,
  checkPermission: CheckPermission,
  context: RequestContext | null,
): Promise<Response | null> {
  const { pathname } = url
  if (!SONG_MUSIC_PATH.test(pathname)) return null
  const refused = checkRoutePermission(
    req,
    pathname,
    SONG_MUSIC_PERMISSIONS,
    checkPermission,
  )
  if (refused) return handleCors(req, refused)

  const respond = (status: number, payload: unknown): Response =>
    handleCors(req, Response.json(payload, { status }))
  const readBody = async <T>(): Promise<Partial<T>> =>
    ((await req.json().catch(() => null)) as Partial<T> | null) ?? {}

  if (pathname === '/api/music/song-suggestions') {
    return respond(200, { data: await getSongSuggestions() })
  }

  if (pathname === '/api/music/song-links') {
    const { links } = await readBody<{ links: SongLinkInput[] }>()
    if (!Array.isArray(links) || !links.every(isSongLink)) {
      return respond(400, { error: 'links must be [{ fileId, songId }]' })
    }
    for (const { fileId, songId } of links) {
      const file = getFileById(fileId)
      if (!file || !getSongById(songId)) {
        return respond(404, { error: 'Music file or song not found' })
      }
      linkSongMusic(file.path, songId)
    }
    refreshQueueState()
    return respond(200, { data: { linked: links.length } })
  }

  if (pathname.startsWith('/api/music/song-show')) {
    if (pathname.endsWith('/stop')) stopPlayerSong()
    if (pathname.endsWith('/show') && !(await showPlayerSong(context?.userId)))
      return respond(409, { error: 'No song is linked to what plays' })
    return respond(200, { data: getSongShow() })
  }

  const id = Number(pathname.match(/\d+/)?.[0])
  if (pathname.startsWith('/api/songs/')) {
    return respond(200, { data: await getSongMusic(id) })
  }

  const file = getFileById(id)
  if (!file) return respond(404, { error: 'Music file not found' })

  if (req.method === 'DELETE') {
    rejectSongMusic(file.path, Number(pathname.split('/').at(-1)))
    refreshQueueState()
    return respond(200, { data: { removed: true } })
  }
  if (pathname.endsWith('/timing/stop')) {
    await stopMusicPreview(id)
    return respond(200, { data: { stopped: true } })
  }

  const link = getSongMusicLink(file.path)
  if (!link) return respond(404, { error: 'The file has no song' })

  if (pathname.endsWith('/timing/play')) {
    const { repeats, fromSeconds = 0 } = await readBody<{
      repeats: number
      fromSeconds: number
    }>()
    if (!isRepeats(repeats) || typeof fromSeconds !== 'number') {
      return respond(400, { error: 'repeats must be 1 to 20' })
    }
    const result = await playMusicPreview(
      file,
      repeats,
      Math.max(0, fromSeconds),
    )
    return respond(200, {
      data: { audible: result === 'audible', stopped: result === 'stopped' },
    })
  }

  if (req.method === 'PUT') {
    const { verseTimes = null, repeats = null } = await readBody<{
      verseTimes: number[] | null
      repeats: number | null
    }>()
    const slideCount = getTimedSlides(link.songId).length
    if (
      (repeats !== null && !isRepeats(repeats)) ||
      (verseTimes !== null &&
        (repeats === null || !areVerseTimes(verseTimes, slideCount)))
    ) {
      return respond(400, {
        error: `verseTimes must be ${slideCount} rising seconds with their repeats, or null`,
      })
    }
    setLinkTiming(link.id, { verseTimes, repeats })
  }
  const tried = Number(url.searchParams.get('repeats') ?? Number.NaN)
  return respond(200, { data: await describeTiming(file, link.songId, tried) })
}

interface SongLinkInput {
  fileId: number
  songId: number
}

function isSongLink(link: SongLinkInput): boolean {
  return Number.isInteger(link?.fileId) && Number.isInteger(link?.songId)
}

function isRepeats(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= 1 &&
    (value as number) <= MOST_REPEATS
  )
}

function areVerseTimes(times: unknown, slideCount: number): boolean {
  return (
    Array.isArray(times) &&
    times.length === slideCount &&
    times.every(
      (time, index) =>
        typeof time === 'number' &&
        time >= 0 &&
        (index === 0 || time >= times[index - 1]),
    )
  )
}

/** The slides with their times, for the player and the times' dialog. */
async function describeTiming(
  file: MusicFile,
  songId: number,
  tryRepeats: number,
) {
  return {
    slides: getTimedSlides(songId),
    timing: await getMusicTiming(
      file,
      isRepeats(tryRepeats) ? tryRepeats : undefined,
    ),
  }
}
