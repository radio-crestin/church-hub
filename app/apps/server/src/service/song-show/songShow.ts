import {
  clearScreens,
  moveSong,
  showSong,
  songOnScreens,
} from './songOnScreens'
import type { SongShowState } from './types'
import { createLogger } from '../../utils/logger'
import { broadcastSongShow } from '../../websocket'
import { slideAtTime } from '../midi-audio/verseStartTimes'
import { getFileById } from '../music'
import {
  type CurrentTrack,
  getCurrentTrack,
  getPlaybackSeconds,
} from '../music-player'
import { getPresentationState } from '../presentation/presentation-state'
import { endScreenShareSession } from '../screen-share/session'
import { getMusicTiming, getTimedSlides, type LinkedSong } from '../song-music'

const logger = createLogger('song-show')

const TICK_MS = 250
/** A slide goes up this much before its first note: people read, then sing. */
const LEAD_SECONDS = 0.3

const OFF: SongShowState = {
  showing: false,
  song: null,
  slideIndex: 0,
  slideCount: 0,
  byHand: false,
}

/** The track being followed; without a song, the screens stay empty. */
interface FollowedTrack {
  key: string
  song: LinkedSong | null
  times: number[]
}

let state = OFF
let track: FollowedTrack | null = null
/** The track whose times are being read; a newer one takes its place. */
let loading: { key: string } | null = null
let timer: ReturnType<typeof setInterval> | null = null
/** Who pressed the button: the screens show their chord versions. */
let presenterUserId: number | undefined

export function getSongShow(): SongShowState {
  return state
}

function setState(next: SongShowState): void {
  if (JSON.stringify(next) === JSON.stringify(state)) return
  state = next
  broadcastSongShow(state)
}

function turnOff(reason: string, { clear }: { clear: boolean }): void {
  if (!state.showing) return
  logger.info(`The player's song is off the screens: ${reason}`)
  if (timer) clearInterval(timer)
  timer = null
  if (clear && track?.song && songOnScreens(track.song.id)) clearScreens()
  track = null
  loading = null
  setState(OFF)
}

function keyOf(current: CurrentTrack): string {
  return `${current.id}:${current.song?.id ?? ''}`
}

/** The second each slide of the track's song starts at; none without one. */
async function slideTimes(current: CurrentTrack): Promise<number[]> {
  const file = getFileById(current.fileId)
  if (!file?.song || getTimedSlides(file.song.id).length === 0) return []
  // Nothing to time it by: its first slide, moved on by hand.
  return (await getMusicTiming(file))?.times ?? [0]
}

function dueSlide(times: readonly number[]): number {
  return slideAtTime(times, getPlaybackSeconds() + LEAD_SECONDS)
}

/** Puts the song of the track that plays now up, once its times are known. */
async function startTrack(current: CurrentTrack): Promise<void> {
  const key = keyOf(current)
  if (loading?.key === key) return
  const load = { key }
  loading = load
  const times = await slideTimes(current)
  if (loading !== load) return
  loading = null

  const isFirst = track === null
  const song = times.length > 0 ? current.song : null
  if (!song) {
    if (track?.song) clearScreens()
    track = { key, song, times }
    setState({ ...OFF, showing: true })
    return
  }
  const slideIndex = dueSlide(times)
  showSong(song.id, slideIndex, presenterUserId, { keepHidden: !isFirst })
  track = { key, song, times }
  setState({
    showing: true,
    song,
    slideIndex,
    slideCount: songOnScreens(song.id)?.slides.length ?? 0,
    byHand: false,
  })
}

/**
 * Keeps up with the operator, then with the music. Something else on the
 * screens, or nothing where the song was: they took over, and it ends. Another
 * slide of the song: it stays until they follow the music again.
 */
function tick(): void {
  const onScreens = track?.song ? songOnScreens(track.song.id) : null
  if (track) {
    const tookOver = track.song
      ? !onScreens
      : getPresentationState().temporaryContent !== null
    if (tookOver) return turnOff('an operator took over', { clear: false })
  }

  const current = getCurrentTrack()
  if (!current) return turnOff('the music ended', { clear: true })
  if (!track || track.key !== keyOf(current)) {
    startTrack(current).catch((error) => {
      logger.error(`Could not show the song of ${current.path}: ${error}`)
      turnOff('its slides could not be read', { clear: true })
    })
    return
  }

  if (!onScreens) return
  if (onScreens.currentSlideIndex !== state.slideIndex) {
    setState({
      ...state,
      slideIndex: onScreens.currentSlideIndex,
      byHand: true,
    })
  }
  if (state.byHand) return
  const slideIndex = dueSlide(track.times)
  if (slideIndex === state.slideIndex) return
  moveSong(onScreens, slideIndex)
  setState({ ...state, slideIndex })
}

/**
 * Puts the player's song on the screens at the slide its music has reached,
 * and follows it from there; again after a slide changed by hand. False when
 * no song is linked to what plays.
 */
export async function showPlayerSong(
  userId: number | undefined,
): Promise<boolean> {
  const current = getCurrentTrack()
  if (!current?.song) return false
  endScreenShareSession()
  presenterUserId = userId
  track = null
  loading = null
  state = { ...state, showing: true }
  timer ??= setInterval(tick, TICK_MS)
  await startTrack(current)
  return true
}

/** Takes the song off the screens; the music goes on. */
export function stopPlayerSong(): void {
  turnOff('stopped', { clear: true })
}
