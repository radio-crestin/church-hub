import { basename } from 'node:path'

import { AUDIO_SERVER_URL } from './audioServerUrl'
import { latestOnly } from './latestOnly'
import {
  getNowPlayingQueue,
  getQueueItemAtIndex,
  getQueueLength,
  insertIntoNowPlaying,
} from './now-playing'
import {
  aimAtPassEnd,
  followPassEnd,
  getLastPass,
  setPlayedParts,
} from './playOnce'
import { orderUpcoming } from './queue-order'
import {
  followSystemVolume,
  readSystemVolume,
  setSystemVolume,
  unfollowSystemVolume,
} from './systemVolume'
import { type Playable, prepareNext, toPlayable } from './toPlayable'
import {
  type CurrentTrack,
  MAX_STOP_FADE_SECONDS,
  type MusicPlayerCommand,
  type MusicPlayerState,
  type MusicSettings,
  type NowPlayingItem,
  PLAY_FAILED,
  QUEUE_ORDERS,
  type QueueItemSummary,
  type QueueOrder,
} from './types'
import { writeSoon } from '../../db/writeSoon'
import { readSwitchedOff } from '../automations/gate/switchedOff'
import { MUSIC_FADE } from '../automations/providers/musicFadeKey'
import { recordPlay } from '../music/recordPlay'
import { getSetting, upsertSetting } from '../settings'

const LOG_PREFIX = '[MusicPlayer]'

// Settings keys for persistence
const SETTING_VOLUME = 'music_player_volume'
const SETTING_QUEUE_ORDER = 'music_player_queue_order'
const SETTING_CURRENT_INDEX = 'music_player_current_index'
const SETTING_LOOP = 'music_player_loop'
const SETTING_REPEAT_VERSES = 'music_player_repeat_verses'
const SETTING_START_AT_ZERO_VOLUME = 'music_player_start_at_zero_volume'
const SETTING_STOP_FADE_SECONDS = 'music_player_stop_fade_seconds'
const SETTING_ZERO_VOLUME_AFTER_STOP = 'music_player_zero_volume_after_stop'
const SETTING_SYNC_SYSTEM_VOLUME = 'music_player_sync_system_volume'

const DEFAULT_VOLUME = 50
const DEFAULT_STOP_FADE_SECONDS = 3
/** A moving volume is saved, with the whole state sent, once it rests. */
const VOLUME_RESTS_MS = 300
/** A fade this much longer than asked: the audio server went away. */
const STOP_OVERDUE_MS = 3000

interface AudioServerState {
  is_playing: boolean
  /** Stopped, and still fading out. */
  is_stopping: boolean
  current_time: number
  duration: number
  volume: number
  is_muted: boolean
  current_file: string | null
}

let stateCallback: ((state: MusicPlayerState) => void) | null = null
let volumeCallback: ((volume: number) => void) | null = null
let volumeRests: ReturnType<typeof setTimeout> | null = null
/** The stop whose fade is running: what follows it, and when it is overdue. */
let stopping: { pressed: boolean; overdueAt: number } | null = null
let statePollingInterval: ReturnType<typeof setInterval> | null = null
/** Polls go on until then even when not playing, to see a command land. */
let pollUntil = 0
const POLL_MS = 500
const POLL_AFTER_COMMAND_MS = 2000
let audioServerAvailable = false
/**
 * Counts the commands sent to the audio server, so a state poll that left
 * before one cannot undo it (show a track just started as stopped).
 */
let commandCount = 0
/**
 * Counts what was asked to play, stop or pause: a track still being prepared
 * starts only while it is the last of them.
 */
let startCount = 0
/** The file the audio server is opening now: it plays once that is done. */
let opening: Promise<unknown> | null = null
/** When `currentTime` was read, for the position between two polls. */
let timeReadAt = 0

let playerState: MusicPlayerState = {
  isPlaying: false,
  isPreparing: false,
  isStopping: false,
  currentTime: 0,
  duration: 0,
  volume: DEFAULT_VOLUME,
  isMuted: false,
  queueOrder: 'in_order',
  loop: false,
  repeatVerses: true,
  startAtZeroVolume: false,
  stopFadeSeconds: DEFAULT_STOP_FADE_SECONDS,
  zeroVolumeAfterStop: false,
  syncSystemVolume: false,
  canSyncSystemVolume: false,
  currentIndex: -1,
  queueLength: 0,
  currentTrack: null,
  queue: [],
  error: null,
  playCountedAt: 0,
  updatedAt: Date.now(),
}

/** Playing, or stopped and still fading out: its time goes on. */
function isHeard(): boolean {
  return playerState.isPlaying || playerState.isStopping
}

/** Whether the partial state differs from the player's (by value). */
function changesState(partial: Partial<MusicPlayerState>): boolean {
  return (Object.keys(partial) as (keyof MusicPlayerState)[]).some((key) => {
    const before = playerState[key]
    const after = partial[key]
    if (before === after) return false
    if (typeof before !== 'object' || typeof after !== 'object') return true
    return JSON.stringify(before) !== JSON.stringify(after)
  })
}

/**
 * Applies a state change and tells the clients, only when something really
 * changed: an idle player sends nothing.
 */
function updateState(partial: Partial<MusicPlayerState>): void {
  if (partial.currentTime !== undefined) timeReadAt = Date.now()
  if (!changesState(partial)) return
  playerState = {
    ...playerState,
    ...partial,
    updatedAt: Date.now(),
  }
  followPassEnd(isHeard() ? getPlaybackSeconds() : null, endAfterPass)
  stateCallback?.(playerState)
  followPlayback()
}

async function audioRequest(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
): Promise<unknown> {
  try {
    const options: RequestInit = {
      method,
      headers: { 'Content-Type': 'application/json' },
    }
    if (body !== undefined) {
      options.body = JSON.stringify(body)
    }
    const response = await fetch(`${AUDIO_SERVER_URL}${path}`, options)
    if (method === 'POST') commandCount++
    return await response.json()
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
    console.error(LOG_PREFIX, `Audio request ${method} ${path} failed:`, error)
    return null
  }
}

/** Saves the player's settings a moment later: a volume drag is one save. */
function persistPlayerSettings(): void {
  writeSoon('music-player-settings', savePlayerSettings)
}

function savePlayerSettings(): void {
  upsertSetting('app_settings', {
    key: SETTING_VOLUME,
    value: String(playerState.volume),
  })
  upsertSetting('app_settings', {
    key: SETTING_QUEUE_ORDER,
    value: playerState.queueOrder,
  })
  upsertSetting('app_settings', {
    key: SETTING_CURRENT_INDEX,
    value: String(playerState.currentIndex),
  })
  upsertSetting('app_settings', {
    key: SETTING_LOOP,
    value: String(playerState.loop),
  })
  upsertSetting('app_settings', {
    key: SETTING_REPEAT_VERSES,
    value: String(playerState.repeatVerses),
  })
  upsertSetting('app_settings', {
    key: SETTING_START_AT_ZERO_VOLUME,
    value: String(playerState.startAtZeroVolume),
  })
  upsertSetting('app_settings', {
    key: SETTING_STOP_FADE_SECONDS,
    value: String(playerState.stopFadeSeconds),
  })
  upsertSetting('app_settings', {
    key: SETTING_ZERO_VOLUME_AFTER_STOP,
    value: String(playerState.zeroVolumeAfterStop),
  })
  upsertSetting('app_settings', {
    key: SETTING_SYNC_SYSTEM_VOLUME,
    value: String(playerState.syncSystemVolume),
  })
}

function loadPersistedSettings(): MusicSettings & {
  volume: number
  queueOrder: QueueOrder
  currentIndex: number
  loop: boolean
  repeatVerses: boolean
  startAtZeroVolume: boolean
} {
  const volumeSetting = getSetting('app_settings', SETTING_VOLUME)
  const orderSetting = getSetting('app_settings', SETTING_QUEUE_ORDER)
  const indexSetting = getSetting('app_settings', SETTING_CURRENT_INDEX)
  const isOn = (key: string) =>
    getSetting('app_settings', key)?.value === 'true'

  // Rounded: older versions saved the audio server's float (36.99…)
  const savedVolume = Number(volumeSetting?.value)
  const volume = Number.isFinite(savedVolume)
    ? Math.round(savedVolume)
    : DEFAULT_VOLUME
  const queueOrder =
    QUEUE_ORDERS.find((order) => order === orderSetting?.value) ?? 'in_order'
  const currentIndex = indexSetting ? Number(indexSetting.value) : -1

  return {
    volume,
    queueOrder,
    currentIndex,
    loop: isOn(SETTING_LOOP),
    // On until someone turns it off.
    repeatVerses:
      getSetting('app_settings', SETTING_REPEAT_VERSES)?.value !== 'false',
    startAtZeroVolume: isOn(SETTING_START_AT_ZERO_VOLUME),
    stopFadeSeconds: toStopFadeSeconds(
      getSetting('app_settings', SETTING_STOP_FADE_SECONDS)?.value,
    ),
    zeroVolumeAfterStop: isOn(SETTING_ZERO_VOLUME_AFTER_STOP),
    syncSystemVolume: isOn(SETTING_SYNC_SYSTEM_VOLUME),
  }
}

function toStopFadeSeconds(value: unknown): number {
  const seconds = Number(value ?? DEFAULT_STOP_FADE_SECONDS)
  if (!Number.isFinite(seconds)) return DEFAULT_STOP_FADE_SECONDS
  return Math.min(MAX_STOP_FADE_SECONDS, Math.max(0, seconds))
}

/** Whether the computer does the loudness, at the music's own volume. */
function followsSystem(): boolean {
  return playerState.syncSystemVolume && playerState.canSyncSystemVolume
}

/**
 * How loud the audio server plays: full while the computer's own volume does
 * the loudness, so nothing is turned down twice.
 */
function playerLevel(): number {
  return followsSystem() ? 100 : playerState.volume
}

const sendPlayerLevel = latestOnly((level: number) =>
  audioRequest('POST', '/volume', { level }),
)

/**
 * Shows a volume on every page. While it moves only the volume itself goes
 * out: the whole state, with its queue, once it rests.
 */
function showVolume(volume: number): void {
  if (volume === playerState.volume) return
  playerState = { ...playerState, volume, updatedAt: Date.now() }
  volumeCallback?.(volume)
  if (volumeRests) clearTimeout(volumeRests)
  volumeRests = setTimeout(settleVolume, VOLUME_RESTS_MS)
}

function settleVolume(): void {
  if (!volumeRests) return
  clearTimeout(volumeRests)
  volumeRests = null
  persistPlayerSettings()
  stateCallback?.(playerState)
}

async function setVolume(level: number): Promise<void> {
  // The state first: a state poll that answers meanwhile puts it back on
  // the audio server (keepAudioServerVolume), never the old one.
  showVolume(Math.round(Math.min(100, Math.max(0, level))))
  if (followsSystem()) await setSystemVolume(playerState.volume)
  else await sendPlayerLevel(playerState.volume)
}

/**
 * Follows the audio server's state while something plays (its time, its end),
 * and for a moment after each command; an idle player polls nothing.
 */
function followPlayback(): void {
  if (needsPolling()) startStatePolling()
}

function needsPolling(): boolean {
  return (
    playerState.isPlaying || playerState.isStopping || Date.now() < pollUntil
  )
}

/** Polls a moment from now on, to see a command land on the audio server. */
function followCommand(): void {
  pollUntil = Date.now() + POLL_AFTER_COMMAND_MS
  startStatePolling()
}

/**
 * Poll the audio server for playback state updates.
 */
function startStatePolling(): void {
  if (statePollingInterval || !audioServerAvailable) return

  statePollingInterval = setInterval(async () => {
    if (!audioServerAvailable) return
    if (!needsPolling()) {
      stopStatePolling()
      return
    }
    if (stopping && Date.now() > stopping.overdueAt) await finishStop()

    try {
      const commandsBefore = commandCount
      const result = (await audioRequest(
        'GET',
        '/state',
      )) as AudioServerState | null

      if (!result || commandsBefore !== commandCount) return

      if (playerState.isStopping) {
        if (result.is_stopping)
          updateState({ currentTime: result.current_time })
        else await finishStop()
        return
      }

      const wasPlaying = playerState.isPlaying
      const isNowPlaying = result.is_playing

      updateState({
        isPlaying: isNowPlaying,
        currentTime: result.current_time,
        duration:
          result.duration > 0
            ? (getLastPass()?.stopsAt ?? result.duration)
            : playerState.duration,
      })
      await keepAudioServerVolume(result)

      // Detect track end: was playing, now not playing, and we have a current
      // track from the queue (a file played by itself, fileId -1, just ends)
      if (
        wasPlaying &&
        !isNowPlaying &&
        playerState.currentTrack &&
        playerState.currentTrack.fileId >= 0
      ) {
        // Check if track reached the end (within 0.5s of duration)
        if (
          result.duration > 0 &&
          result.current_time >= result.duration - 0.5
        ) {
          playNext().catch((err) => {
            // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
            console.error(LOG_PREFIX, 'Error playing next track:', err)
          })
        }
      }
    } catch {
      // Silently ignore polling errors
    }
  }, POLL_MS)
}

/**
 * The player's volume is the one the user set (and saved): an audio server
 * that reports another, e.g. one that restarted at its default, gets it back.
 */
async function keepAudioServerVolume(result: AudioServerState): Promise<void> {
  if (Math.round(result.volume) !== playerLevel()) {
    await sendPlayerLevel(playerLevel())
  }
  if (result.is_muted !== playerState.isMuted) {
    await audioRequest('POST', '/mute', { muted: playerState.isMuted })
  }
}

function stopStatePolling(): void {
  if (statePollingInterval) {
    clearInterval(statePollingInterval)
    statePollingInterval = null
  }
}

async function waitForAudioServer(
  maxRetries = 30,
  delayMs = 500,
): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(`${AUDIO_SERVER_URL}/health`)
      if (response.ok) {
        return true
      }
    } catch {
      // Server not ready yet
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs))
  }
  return false
}

export async function initializeMusicPlayer(): Promise<boolean> {
  restorePlayerState()
  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.log(LOG_PREFIX, 'Waiting for audio server...')

  const found = await waitForAudioServer()
  // A first command took it on meanwhile (ensureAudioServer)
  if (audioServerAvailable) return true
  audioServerAvailable = found

  if (!audioServerAvailable) {
    // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
    console.warn(
      LOG_PREFIX,
      'Audio server not available, music player disabled',
    )
    return false
  }

  await connectAudioServer()
  return true
}

/**
 * The saved volume, queue order, queue and track, shown from the start,
 * before (and without) an audio server. The track is not loaded: Play
 * starts it (see play).
 */
function restorePlayerState(): void {
  const persisted = loadPersistedSettings()
  updateState({
    volume: persisted.startAtZeroVolume ? 0 : persisted.volume,
    queueOrder: persisted.queueOrder,
    loop: persisted.loop,
    repeatVerses: persisted.repeatVerses,
    startAtZeroVolume: persisted.startAtZeroVolume,
    stopFadeSeconds: persisted.stopFadeSeconds,
    zeroVolumeAfterStop: persisted.zeroVolumeAfterStop,
    syncSystemVolume: persisted.syncSystemVolume,
  })
  refreshQueueState()

  // A negative OFFSET reads the first row: -1 (no track) is checked here
  const item =
    persisted.currentIndex >= 0
      ? getQueueItemAtIndex(persisted.currentIndex)
      : null
  if (item) {
    updateState({
      currentIndex: persisted.currentIndex,
      currentTrack: trackOf(item),
    })
  }
}

/** Gives the audio server the player's volume and follows its state. */
async function connectAudioServer(): Promise<void> {
  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.log(LOG_PREFIX, 'Audio server connected')
  await connectSystemVolume()
  await sendPlayerLevel(playerLevel())
  // Read the audio server's state once (it may already be playing)
  followCommand()
  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.log(LOG_PREFIX, 'Music player initialized')
}

/**
 * Whether the computer's volume can be followed here. Where it is, the music
 * takes it over, unless it is to start at zero.
 */
async function connectSystemVolume(): Promise<void> {
  const { supported, level } = await readSystemVolume()
  updateState({ canSyncSystemVolume: supported })
  if (!followsSystem()) return
  if (playerState.startAtZeroVolume) await setSystemVolume(playerState.volume)
  else if (level !== null) showVolume(level)
  followSystemVolume(showVolume)
}

/** The music's volume and the computer's as one, or each its own again. */
async function setSyncSystemVolume(enabled: boolean): Promise<void> {
  if (enabled === playerState.syncSystemVolume) return
  updateState({ syncSystemVolume: enabled })
  if (!playerState.canSyncSystemVolume) return
  if (enabled) {
    // The computer first, so the music at full level is never too loud.
    await setSystemVolume(playerState.volume)
    followSystemVolume(showVolume)
  } else {
    unfollowSystemVolume()
  }
  await sendPlayerLevel(playerLevel())
}

export function shutdownMusicPlayer(): void {
  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.log(LOG_PREFIX, 'Shutting down music player')

  stopStatePolling()
  unfollowSystemVolume()
  settleVolume()

  // Stop playback on the audio server
  audioRequest('POST', '/stop').catch(() => {
    // Ignore errors during shutdown
  })

  audioServerAvailable = false

  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.log(LOG_PREFIX, 'Music player shutdown complete')
}

async function seekTo(time: number): Promise<void> {
  await audioRequest('POST', '/seek', { time })
  aimAtPassEnd(playerState.repeatVerses, time)
  updateState({ currentTime: time })
}

/**
 * The tune played once and is not to start over: on to the next track, or
 * the end of the stop that was fading it out.
 */
async function endAfterPass(): Promise<void> {
  if (playerState.isStopping) {
    await stop({ atOnce: true, pressed: false })
    return
  }
  startCount += 1
  const start = startCount
  await audioRequest('POST', '/stop')
  if (start === startCount) await playNext()
}

/**
 * Starts a file on the audio server. One it cannot open or decode (moved,
 * deleted, not audio) stops the player with PLAY_FAILED, shown in the
 * player, instead of seeming to play while the track before goes on.
 */
async function loadAndPlayFile(filePath: string): Promise<void> {
  const start = startCount
  const asked = audioRequest('POST', '/play', { path: filePath })
  opening = asked
  const answer = (await asked) as { error?: string } | null
  if (opening === asked) opening = null
  if (answer && !answer.error) {
    // Playing from now on, not from the next poll on: what stops the music asks.
    if (start === startCount) updateState({ isPlaying: true })
    updateState({ error: null })
    return
  }
  // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
  console.error(
    LOG_PREFIX,
    `Cannot play ${filePath}: ${answer?.error ?? 'no answer from the audio server'}`,
  )
  // The audio server keeps playing the track before: stop it too.
  await audioRequest('POST', '/stop')
  updateState({ isPlaying: false, currentTime: 0, error: PLAY_FAILED })
}

// The queue is kept in its chosen order (see setQueueOrder), so the next
// track is always the one after the current; after the last, the first when
// the queue repeats.
async function playNext(): Promise<void> {
  const queueLength = getQueueLength()
  const nextIndex = playerState.currentIndex + 1

  if (nextIndex < queueLength) {
    await playAtIndex(nextIndex)
  } else if (playerState.loop && queueLength > 0) {
    await playAtIndex(0)
  } else {
    updateState({
      isPlaying: false,
      currentTime: 0,
      currentIndex: -1,
      currentTrack: null,
    })
    persistPlayerSettings()
  }
}

async function playPrevious(): Promise<void> {
  if (playerState.currentTime > 3) {
    await seekTo(0)
    return
  }

  const prevIndex = playerState.currentIndex - 1
  if (prevIndex >= 0) {
    await playAtIndex(prevIndex)
  } else {
    await seekTo(0)
  }
}

function trackOf(item: NowPlayingItem): CurrentTrack {
  return {
    id: item.id,
    fileId: item.fileId,
    path: item.file.path,
    filename: item.file.filename,
    title: item.file.title ?? undefined,
    artist: item.file.artist ?? undefined,
    album: item.file.album ?? undefined,
    duration: item.file.duration ?? undefined,
    format: item.file.format,
    song: item.file.song,
  }
}

async function playAtIndex(index: number): Promise<void> {
  const item = getQueueItemAtIndex(index)
  if (!item) {
    // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
    console.warn(LOG_PREFIX, 'No item at index:', index)
    return
  }

  stopping = null
  updateState({
    isStopping: false,
    currentIndex: index,
    currentTrack: trackOf(item),
    queueLength: getQueueLength(),
    // The slides that follow it start at its first (service/song-show).
    currentTime: 0,
  })

  persistPlayerSettings()

  if (!(await loadLibraryFile(item))) return
  followCommand()
  recordPlay(item.fileId, () => updateState({ playCountedAt: Date.now() }))
  refreshQueueState()
  prepareNext(
    getQueueItemAtIndex(index + 1) ??
      (playerState.loop ? getQueueItemAtIndex(0) : null),
  )
}

/**
 * Plays a track of the library; a MIDI file's audio is made first, in
 * silence. False when something else was asked for meanwhile.
 */
async function loadLibraryFile(item: NowPlayingItem): Promise<boolean> {
  startCount += 1
  const start = startCount
  let playable: Playable | null = { path: item.file.path, parts: [] }
  if (item.file.format === 'midi') {
    playable = await prepareMidi(item)
    if (start !== startCount) return false
  }
  updateState({ isPreparing: false })
  setPlayedParts(playable?.parts ?? [])
  aimAtPassEnd(playerState.repeatVerses, 0)
  if (playable) await loadAndPlayFile(playable.path)
  return true
}

/** A MIDI file's audio; null (PLAY_FAILED) when it has none. */
async function prepareMidi(item: NowPlayingItem): Promise<Playable | null> {
  updateState({ isPlaying: false, isPreparing: true, error: null })
  await audioRequest('POST', '/stop')
  try {
    return await toPlayable(item.file)
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
    console.error(LOG_PREFIX, `Cannot play ${item.file.path}:`, error)
    updateState({ error: PLAY_FAILED })
    return null
  }
}

/**
 * Plays a track now, keeping the queue: where it already is in the queue,
 * else right after the current one.
 */
async function playFile(fileId: number): Promise<void> {
  const queued = getNowPlayingQueue().findIndex(
    (item) => item.fileId === fileId,
  )
  if (queued !== -1) {
    await playAtIndex(queued)
    return
  }
  const index = playerState.currentIndex + 1
  insertIntoNowPlaying(fileId, index)
  await playAtIndex(index)
}

/**
 * Resumes the track the audio server holds. False when it holds none: it
 * (re)started after the track was chosen, e.g. one restored at start-up, or
 * the track ended.
 */
async function resumeLoadedTrack(): Promise<boolean> {
  if (!playerState.currentTrack) return false
  await audioRequest('POST', '/resume')
  const state = (await audioRequest('GET', '/state')) as AudioServerState | null
  if (!state?.is_playing) return false
  stopping = null
  updateState({ isPlaying: true, isStopping: false })
  return true
}

/** Goes on with the current track, else starts it (or the queue's first). */
async function play(): Promise<void> {
  if (await resumeLoadedTrack()) return
  if (getQueueLength() === 0) return
  await playAtIndex(Math.max(playerState.currentIndex, 0))
}

/** An audio server that came up after the start is taken on at first use. */
async function ensureAudioServer(action: string): Promise<boolean> {
  if (!audioServerAvailable && (await waitForAudioServer(1, 0))) {
    audioServerAvailable = true
    await connectAudioServer()
  }
  if (!audioServerAvailable) {
    // biome-ignore lint/suspicious/noConsole: Server-side logging for audio
    console.warn(
      LOG_PREFIX,
      `Cannot execute '${action}': audio server not available`,
    )
  }
  return audioServerAvailable
}

/**
 * Plays a file that is not in the music library (a presentation's rendered
 * MIDI audio) in place of the queue's track, with the player's volume; the
 * queue stays as it is and does not move on when the file ends. False when
 * there is no audio server.
 */
export async function playAudioFile(
  path: string,
  title: string,
): Promise<boolean> {
  if (!(await ensureAudioServer('play_audio_file'))) return false
  startCount += 1
  stopping = null
  setPlayedParts([])
  updateState({
    isPreparing: false,
    isStopping: false,
    currentIndex: -1,
    currentTrack: {
      id: -1,
      fileId: -1,
      path,
      filename: basename(path),
      title,
      song: null,
    },
  })
  await loadAndPlayFile(path)
  followCommand()
  updateState({ isPlaying: true, currentTime: 0 })
  return true
}

/**
 * Fades the music out, then stops it (finishStop). At once when it is asked
 * to, when nothing is heard, and on a second stop during the fade.
 */
async function stop({
  atOnce,
  pressed,
}: {
  atOnce: boolean
  pressed: boolean
}): Promise<void> {
  startCount += 1
  if (opening) {
    // Sent beside it, the stop may get there first, and the file plays on.
    const asked = startCount
    await opening
    if (asked !== startCount) return
  }
  const fades = playerState.isPlaying && !playerState.isStopping && !atOnce
  const fadeSeconds =
    fades && !readSwitchedOff().has(MUSIC_FADE)
      ? playerState.stopFadeSeconds
      : 0
  if (fadeSeconds === 0) {
    await audioRequest('POST', '/stop')
    stopping = { pressed: pressed || stopping?.pressed === true, overdueAt: 0 }
    await finishStop()
    return
  }
  // Sent first: a poll from before it would show the fade as over already.
  await audioRequest('POST', '/stop', { fadeSeconds })
  stopping = {
    pressed,
    overdueAt: Date.now() + fadeSeconds * 1000 + STOP_OVERDUE_MS,
  }
  updateState({ isPlaying: false, isPreparing: false, isStopping: true })
}

/** The music has stopped: no track any more, and no volume if asked for. */
async function finishStop(): Promise<void> {
  const pressed = stopping?.pressed === true
  stopping = null
  updateState({
    isPlaying: false,
    isPreparing: false,
    isStopping: false,
    currentTime: 0,
    currentTrack: null,
    currentIndex: -1,
  })
  persistPlayerSettings()
  if (pressed) await zeroVolumeIfAsked()
}

/** Settings > Music: the volume goes to 0 after Stop or Pause is pressed. */
async function zeroVolumeIfAsked(): Promise<void> {
  if (playerState.zeroVolumeAfterStop) await setVolume(0)
}

/** Whether music plays, or is about to: its file is being opened, or its audio made. */
export function isMusicOn(): boolean {
  return playerState.isPlaying || playerState.isPreparing || opening !== null
}

export async function executeCommand(
  command: MusicPlayerCommand,
): Promise<void> {
  if (!(await ensureAudioServer(command.type))) return
  followCommand()

  switch (command.type) {
    case 'play':
      await play()
      break

    case 'pause':
      // Already on its way to silence.
      if (playerState.isStopping) break
      startCount += 1
      await audioRequest('POST', '/pause')
      updateState({ isPlaying: false, isPreparing: false })
      await zeroVolumeIfAsked()
      break

    case 'stop':
      await stop({
        atOnce: command.atOnce === true,
        pressed: command.pressed === true,
      })
      break

    case 'seek':
      await seekTo(command.time)
      break

    case 'volume':
      await setVolume(command.level)
      break

    case 'mute':
      updateState({ isMuted: command.muted })
      await audioRequest('POST', '/mute', { muted: command.muted })
      break

    case 'next':
      await playNext()
      break

    case 'previous':
      await playPrevious()
      break

    case 'play_index':
      await playAtIndex(command.index)
      break

    case 'play_file':
      await playFile(command.fileId)
      break
  }
}

/**
 * Sets what plays next and orders the tracks after the current one by it.
 * Only the queue changes, so it works with no audio server too.
 */
export function setQueueOrder(order: QueueOrder): void {
  updateState({ queueOrder: order })
  persistPlayerSettings()
  orderUpcoming(order, playerState.currentIndex)
  refreshQueueState()
}

/** Whether the queue starts again from its first track after the last. */
export function setLoop(loop: boolean): void {
  updateState({ loop })
  persistPlayerSettings()
}

/** Whether a linked MIDI tune plays again until its song's last verse. */
export function setRepeatVerses(repeat: boolean): void {
  aimAtPassEnd(repeat, getPlaybackSeconds())
  updateState({ repeatVerses: repeat })
  persistPlayerSettings()
  // Its length changes with it, playing or paused.
  followCommand()
}

/**
 * Whether the volume starts at 0 each time Church Hub starts, instead of at
 * the last one set.
 */
export function setStartAtZeroVolume(enabled: boolean): void {
  updateState({ startAtZeroVolume: enabled })
  persistPlayerSettings()
}

/** Settings > Music: how the music stops, and whose volume it follows. */
export async function setMusicSettings({
  stopFadeSeconds,
  zeroVolumeAfterStop,
  syncSystemVolume,
}: Partial<MusicSettings>): Promise<void> {
  if (stopFadeSeconds !== undefined) {
    updateState({ stopFadeSeconds: toStopFadeSeconds(stopFadeSeconds) })
  }
  if (zeroVolumeAfterStop !== undefined) {
    updateState({ zeroVolumeAfterStop: zeroVolumeAfterStop === true })
  }
  if (syncSystemVolume !== undefined) {
    await setSyncSystemVolume(syncSystemVolume === true)
  }
  persistPlayerSettings()
}

/** Orders newly added tracks among the upcoming ones by the queue order. */
export function applyQueueOrder(): void {
  // In order, a new track simply goes last, where it was added.
  if (playerState.queueOrder === 'in_order') return
  orderUpcoming(playerState.queueOrder, playerState.currentIndex)
}

function getQueueSummary(): QueueItemSummary[] {
  return getNowPlayingQueue().map((item) => ({
    id: item.id,
    fileId: item.fileId,
    filename: item.file.filename,
    title: item.file.title ?? undefined,
    artist: item.file.artist ?? undefined,
    duration: item.file.duration ?? undefined,
    song: item.file.song,
  }))
}

/**
 * Where the music is, in seconds. Between the state polls the position is
 * carried on by the clock.
 */
export function getPlaybackSeconds(): number {
  if (!isHeard()) return playerState.currentTime
  return playerState.currentTime + (Date.now() - timeReadAt) / 1000
}

export function getCurrentTrack(): CurrentTrack | null {
  return playerState.currentTrack
}

export function getPlayerState(): MusicPlayerState {
  const queue = getQueueSummary()
  return {
    ...playerState,
    queueLength: queue.length,
    queue,
  }
}

export function setStateCallback(
  callback: (state: MusicPlayerState) => void,
): void {
  stateCallback = callback
}

export function setVolumeCallback(callback: (volume: number) => void): void {
  volumeCallback = callback
}

export function isPlayerAvailable(): boolean {
  return audioServerAvailable
}

export interface MpvStatus {
  available: boolean
  installed: boolean
}

export function getMpvStatus(): MpvStatus {
  return {
    available: audioServerAvailable,
    installed: true, // Always "installed" since it's embedded in the binary
  }
}

/**
 * Reloads the queue into the state. The current track keeps its place by its
 * id, so removing or reordering tracks before it never changes what plays.
 */
export function refreshQueueState(): void {
  const queue = getQueueSummary()
  const { currentTrack } = playerState
  // A presentation's MIDI audio plays in place of the queue's track.
  if (currentTrack && currentTrack.fileId < 0) {
    updateState({ queueLength: queue.length, queue })
    return
  }
  const currentIndex = currentTrack
    ? queue.findIndex((item) => item.id === currentTrack.id)
    : playerState.currentIndex
  const queued = queue[currentIndex]
  updateState({
    queueLength: queue.length,
    queue,
    currentIndex,
    // Its song may have been linked, changed or renamed meanwhile.
    currentTrack:
      currentTrack && queued ? { ...currentTrack, song: queued.song } : null,
  })
}
