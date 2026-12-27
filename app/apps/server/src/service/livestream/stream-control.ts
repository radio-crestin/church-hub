/**
 * Stream Control Service
 * Provides reusable functions for starting/stopping streams
 * Used by both API endpoints and MIDI shortcuts
 *
 * The Stream source setting picks how: `obs-direct` (OBS streams to YouTube
 * itself, Church Hub drives it), `obs-relay` (OBS streams to Church Hub,
 * whose FFmpeg sends it on) or `camera` (Church Hub's FFmpeg captures a
 * camera). The last two also write the stream's HLS.
 */

import { startStreaming, stopStreaming, switchScene } from './obs'
import { stopObsStream } from './obs/stopObsStream'
import { obsConnection } from './obs/websocket-client'
import {
  type CaptureProblem,
  getStreamEngineStatus,
  getStreamSourceConfig,
  isStreamEngineRunning,
  obsDestinationRefusal,
  onStreamEngineGaveUp,
  type StartRefusal,
  StreamStartError,
  startCameraStream,
  startRelayStream,
  stopStreamEngine,
  watchObsAttempts,
} from './stream-engine'
import {
  endStreamSession,
  getStreamSession,
  hlsDirOf,
  type StreamSource,
  startStreamSession,
} from './stream-session'
import type { BroadcastInfo } from './types'
import {
  clearActiveBroadcastCache,
  createBroadcast,
  endBroadcast,
  getActiveBroadcast,
  getAuthStatus,
  getUpcomingBroadcasts,
  getYouTubeConfig,
  setActiveBroadcastCache,
} from './youtube'
import { startChapterLog, stopChapterLog } from './youtube/chapters'
import { getIngestionUrl } from './youtube/getIngestionUrl'
import { refreshTitleDate } from './youtube/refresh-title-date'
import { toErrorMessage } from '../../utils/toErrorMessage'
import {
  broadcastLivestreamStatus,
  broadcastOBSCurrentScene,
  broadcastOBSStreamingStatus,
  broadcastStreamStartProgress,
  setLivestreamStatusProvider,
} from '../../websocket'
import { emitLiveEvent } from '../live-events'
import { onCameraStreamChanged } from '../schedule-automation/automationEvents'

const DEBUG = process.env.DEBUG === 'true'

function log(level: 'debug' | 'info' | 'warning' | 'error', message: string) {
  if (level === 'debug' && !DEBUG) return
  // biome-ignore lint/suspicious/noConsole: logging utility
  console.log(`[${level.toUpperCase()}] [stream-control] ${message}`)
}

// Mutex to prevent concurrent stream start requests
let streamStartInProgress = false

/** The start under way: Stop cancels it (cancelStart). */
let pendingStart: {
  controller: AbortController
  done: Promise<StartResult>
} | null = null

/**
 * Runs a step whose failure must not keep the rest of a stop from running
 * (OBS or YouTube answering an error): logs it and goes on.
 */
async function bestEffort<T>(
  step: string,
  run: () => Promise<T>,
): Promise<T | null> {
  try {
    return await run()
  } catch (error) {
    log('error', `${step}: ${error instanceof Error ? error.message : error}`)
    return null
  }
}

/** Why a start is refused, as the API and the start progress say it. */
const REFUSALS: Record<StartRefusal, string> = {
  'obs-not-on-church-hub':
    'OBS does not send to Church Hub: set it up on the Stream source page',
  'obs-still-on-church-hub':
    'OBS still sends to Church Hub: put its own settings back on the Stream source page',
}

/**
 * The stream Church Hub started, as the pages were last told; null: none.
 * A page opened during a relay or camera stream gets it: nothing else (no
 * OBS, maybe no YouTube) would tell it the stream is live. An OBS → YouTube
 * stream keeps its own signals (OBS's streaming state, YouTube's broadcast).
 */
let liveStatus: Parameters<typeof broadcastLivestreamStatus>[0] | null = null
setLivestreamStatusProvider(() => (isStreamEngineRunning() ? liveStatus : null))

function setLiveStatus(
  status: Parameters<typeof broadcastLivestreamStatus>[0],
) {
  liveStatus = status.isLive ? status : null
  broadcastLivestreamStatus(status)
}

type StartResult = {
  success: boolean
  error?: string
  /** Stop cancelled it before it went live. */
  cancelled?: boolean
  /** Refused before it began: OBS sends somewhere the source does not. */
  refused?: StartRefusal
  /** What keeps the stream's FFmpeg from starting: a camera in use, unplugged… */
  problem?: CaptureProblem
  broadcast?: {
    broadcastId: string
    url: string
    title: string
  }
}

interface StartErrorDetails {
  errorCode?: StartRefusal
  problem?: CaptureProblem
}

/** The start's error goes off the pages: its source or settings changed since. */
export function clearStartError() {
  broadcastStreamStartProgress({
    step: 'cancelled',
    progress: 0,
    updatedAt: Date.now(),
  })
}

/** A start that failed: webhooks hear why, and the half-started stream ends. */
function failStream(error: string) {
  emitLiveEvent('stream.failed', { data: { error } })
  endStreamSession()
}

function reportStartError(
  error: string,
  { errorCode, problem }: StartErrorDetails = {},
) {
  broadcastStreamStartProgress({
    step: 'error',
    progress: 0,
    error,
    errorCode,
    problem,
    updatedAt: Date.now(),
  })
}

/**
 * Check if stream start is currently in progress
 */
export function isStreamStartInProgress(): boolean {
  return streamStartInProgress
}

/**
 * The YouTube broadcast to go live on: the next upcoming one, else a new
 * one with the YouTube settings. Primes the active broadcast cache with it.
 */
async function prepareBroadcast(): Promise<BroadcastInfo> {
  broadcastStreamStartProgress({
    step: 'creating_broadcast',
    progress: 5,
    updatedAt: Date.now(),
  })

  let broadcast: BroadcastInfo

  // Check for an existing upcoming broadcast before creating a new one
  const [upcoming] = await getUpcomingBroadcasts()
  if (upcoming) {
    log(
      'info',
      `Using existing upcoming broadcast: ${upcoming.broadcastId} (${upcoming.title})`,
    )
    broadcast = {
      broadcastId: upcoming.broadcastId,
      title: upcoming.title,
      url: upcoming.url,
      status: 'scheduled',
      scheduledStartTime: upcoming.scheduledStartTime,
    }
  } else {
    log('info', 'No upcoming broadcasts found, creating a new one')
    broadcast = await createBroadcast()
  }

  // Prime the cache so getActiveBroadcast() returns this broadcast
  setActiveBroadcastCache(broadcast)
  return broadcast
}

/** The 5 s YouTube is given to process the broadcast before video arrives. */
async function countDownForYouTube(broadcastId: string, signal: AbortSignal) {
  for (let i = 5; i > 0; i--) {
    broadcastStreamStartProgress({
      step: 'delay_before_stream',
      progress: 15 + (5 - i) * 15,
      secondsLeft: i,
      broadcastId,
      updatedAt: Date.now(),
    })
    await new Promise((resolve) => setTimeout(resolve, 1000))
    signal.throwIfAborted()
  }
}

/** The stream is live: the chapters, the pages, the webhooks hear it. */
async function announceStarted(broadcast: BroadcastInfo | null, title: string) {
  const youtubeConfig = await getYouTubeConfig()
  if (broadcast && youtubeConfig.descriptionChapters) {
    // The chapters are an extra: the stream runs without them.
    startChapterLog(broadcast.broadcastId, Date.now()).catch((error) =>
      log(
        'error',
        `Chapter log not started: ${error instanceof Error ? error.message : error}`,
      ),
    )
  }

  broadcastStreamStartProgress({
    step: 'completed',
    progress: 100,
    broadcastId: broadcast?.broadcastId,
    updatedAt: Date.now(),
  })

  const streamingStatus = obsConnection.getStreamingStatus()
  broadcastOBSStreamingStatus(streamingStatus)
  setLiveStatus({
    isLive: true,
    broadcastId: broadcast?.broadcastId ?? null,
    broadcastUrl: broadcast?.url ?? null,
    title,
    startedAt: Date.now(),
    updatedAt: Date.now(),
  })

  if (broadcast) {
    // Prime cache with the live broadcast so getActiveBroadcast() returns
    // the correct one (YouTube API may still return a stale previous broadcast)
    setActiveBroadcastCache({
      ...broadcast,
      status: 'live',
      actualStartTime: new Date(),
    })
  }

  emitLiveEvent('stream.started')
}

/**
 * Start the livestream from OBS straight to YouTube (`obs-direct`):
 * scene switch, YouTube broadcast creation, OBS streaming.
 */
async function startObsDirectStream(signal: AbortSignal): Promise<StartResult> {
  const youtubeConfig = await getYouTubeConfig()
  const obsStatus = obsConnection.getConnectionStatus()

  // Step 1: Switch to start scene if configured (only if OBS is connected)
  if (youtubeConfig.startSceneName && obsStatus.connected) {
    await switchScene(youtubeConfig.startSceneName)
    broadcastOBSCurrentScene(youtubeConfig.startSceneName)
  }
  signal.throwIfAborted()

  // Step 2: Use existing upcoming broadcast or create a new one
  const broadcast = await prepareBroadcast()
  signal.throwIfAborted()

  startStreamSession({
    source: 'obs-direct',
    title: broadcast.title,
    youtubeUrl: broadcast.url,
    broadcastId: broadcast.broadcastId,
  })

  // Step 3: Wait 5 seconds for YouTube to process the broadcast
  await countDownForYouTube(broadcast.broadcastId, signal)

  // Step 4: Start OBS streaming (only if OBS is connected)
  const currentObsStatus = obsConnection.getConnectionStatus()
  if (currentObsStatus.connected) {
    broadcastStreamStartProgress({
      step: 'starting_obs',
      progress: 90,
      broadcastId: broadcast.broadcastId,
      updatedAt: Date.now(),
    })

    try {
      await startStreaming()
    } catch (obsError) {
      const obsErrorMessage =
        obsError instanceof Error ? obsError.message : 'Failed to start OBS'
      reportStartError(obsErrorMessage)
      failStream(obsErrorMessage)
      return { success: false, error: obsErrorMessage }
    }
  } else {
    // OBS not connected - broadcast error
    reportStartError('Please connect to OBS first')
    failStream('OBS is not connected')
    return { success: false, error: 'OBS is not connected' }
  }

  // Step 5: Complete
  await announceStarted(broadcast, broadcast.title)

  return {
    success: true,
    broadcast: {
      broadcastId: broadcast.broadcastId,
      url: broadcast.url,
      title: broadcast.title,
    },
  }
}

interface YouTubeOutput {
  broadcast: BroadcastInfo | null
  /** Where FFmpeg sends the video (holds the stream key: never logged). */
  ingestionUrl: string | null
}

/**
 * The YouTube side of a relay or camera stream, when YouTube is set up:
 * the broadcast and its ingestion address. Without it (not connected, no
 * stream key bound, YouTube answering an error) the stream still runs,
 * to the HLS only, and the log says why.
 */
async function prepareYouTubeOutput(): Promise<YouTubeOutput> {
  if (!(await getAuthStatus()).isAuthenticated) {
    log('warning', 'YouTube is not connected: streaming to HLS only')
    return { broadcast: null, ingestionUrl: null }
  }
  try {
    const broadcast = await prepareBroadcast()
    const ingestionUrl = await getIngestionUrl(broadcast.broadcastId)
    if (ingestionUrl) return { broadcast, ingestionUrl }
    log(
      'warning',
      'No YouTube stream key bound, or no RTMPS address for it: streaming to HLS only',
    )
  } catch (error) {
    log(
      'error',
      `YouTube not prepared, streaming to HLS only: ${error instanceof Error ? error.message : error}`,
    )
  }
  return { broadcast: null, ingestionUrl: null }
}

/**
 * Start the livestream through Church Hub's FFmpeg: OBS's stream relayed
 * (`obs-relay`, OBS's scenes apply) or the camera captured (`camera`, no
 * OBS). YouTube when it is set up; the HLS always. `signal` (Stop) ends it
 * at its next step.
 */
async function startEngineStream(
  source: Exclude<StreamSource, 'obs-direct'>,
  signal: AbortSignal,
): Promise<StartResult> {
  const config = getStreamSourceConfig()
  const youtubeConfig = await getYouTubeConfig()
  const relay = source === 'obs-relay'
  const obsConnected = obsConnection.getConnectionStatus().connected

  if (relay && youtubeConfig.startSceneName && obsConnected) {
    await switchScene(youtubeConfig.startSceneName)
    broadcastOBSCurrentScene(youtubeConfig.startSceneName)
  }
  signal.throwIfAborted()

  const { broadcast, ingestionUrl } = await prepareYouTubeOutput()
  signal.throwIfAborted()
  const title =
    broadcast?.title ??
    refreshTitleDate(youtubeConfig.titleTemplate, new Date())
  const session = startStreamSession({
    source,
    title,
    youtubeUrl: broadcast?.url ?? null,
    broadcastId: broadcast?.broadcastId ?? null,
  })

  if (broadcast) await countDownForYouTube(broadcast.broadcastId, signal)

  broadcastStreamStartProgress({
    step: 'starting_engine',
    progress: 85,
    broadcastId: broadcast?.broadcastId,
    updatedAt: Date.now(),
  })
  const hlsDir = hlsDirOf(session)
  if (relay) {
    await startRelayStream({
      hlsDir,
      youtubeUrl: ingestionUrl,
      port: config.ingestPort,
      signal,
    })
  } else {
    await startCameraStream({
      hlsDir,
      youtubeUrl: ingestionUrl,
      camera: config.camera,
      signal,
    })
  }
  signal.throwIfAborted()

  // OBS on another computer, not driven by Church Hub, is started there.
  if (relay && obsConnection.getConnectionStatus().connected) {
    broadcastStreamStartProgress({
      step: 'starting_obs',
      progress: 90,
      broadcastId: broadcast?.broadcastId,
      updatedAt: Date.now(),
    })
    // An OBS that streamed here too early waits longer between its tries each
    // time: it is started anew, not left to find Church Hub by itself.
    if (!getStreamEngineStatus().receiving) {
      await stopObsStream()
      await startStreaming()
    }
    signal.throwIfAborted()
  }

  await announceStarted(broadcast, title)
  if (!relay) onCameraStreamChanged(true)

  return {
    success: true,
    ...(broadcast && {
      broadcast: {
        broadcastId: broadcast.broadcastId,
        url: broadcast.url,
        title: broadcast.title,
      },
    }),
  }
}

/**
 * Start the livestream
 * Handles the full flow for the configured source: scene switch, YouTube
 * broadcast creation, OBS streaming or Church Hub's FFmpeg
 * Broadcasts progress via WebSocket so UI can display status
 */
export async function startStream(): Promise<StartResult> {
  // Prevent concurrent stream start requests
  if (streamStartInProgress) {
    log('warning', 'Stream start already in progress')
    return { success: false, error: 'Stream start already in progress' }
  }
  // A failed start ends the engine's stream: never the one that is live.
  if (isStreamEngineRunning()) {
    log('warning', 'A stream already runs')
    return { success: false, error: 'A stream already runs' }
  }

  streamStartInProgress = true
  const controller = new AbortController()
  const done = runStart(controller.signal).finally(() => {
    pendingStart = null
    streamStartInProgress = false
  })
  pendingStart = { controller, done }
  return done
}

async function runStart(signal: AbortSignal): Promise<StartResult> {
  try {
    const { source } = getStreamSourceConfig()
    const refusal = await bestEffort('Checking where OBS sends', () =>
      obsDestinationRefusal(source),
    )
    if (refusal) {
      reportStartError(REFUSALS[refusal], { errorCode: refusal })
      return { success: false, error: REFUSALS[refusal], refused: refusal }
    }
    if (source === 'obs-direct') return await startObsDirectStream(signal)
    return await startEngineStream(source, signal)
  } catch (error) {
    if (signal.aborted) {
      // Stop ends what the start began (stopStream, after cancelStart).
      await stopStreamEngine()
      clearStartError()
      return { success: false, cancelled: true, error: 'Cancelled' }
    }
    const errorMessage =
      error instanceof Error ? error.message : 'Failed to start stream'
    const problem =
      (error instanceof StreamStartError && error.problem) || undefined
    // The pages say it in their own words; the log and webhooks get FFmpeg's.
    const cause = toErrorMessage(
      error instanceof StreamStartError ? error.cause : error,
    )
    log(
      'error',
      `The stream did not start: ${cause}${problem ? ` (${JSON.stringify(problem)})` : ''}`,
    )

    reportStartError(errorMessage, { problem })
    await stopStreamEngine()
    failStream(cause)

    return { success: false, error: errorMessage, problem }
  }
}

/**
 * A start under way stops at its next step (a camera waiting for its
 * first picture at once). Resolves once it has wound down: whether it was
 * cancelled before it went live.
 */
async function cancelStart(): Promise<boolean> {
  const start = pendingStart
  if (!start) return false
  start.controller.abort()
  await stopStreamEngine()
  return (await start.done).cancelled === true
}

/**
 * The pages and the YouTube broadcast learn the stream is over. YouTube or
 * OBS answering an error does not keep the pages from hearing it.
 */
async function announceStopped(
  activeBroadcast: BroadcastInfo | null,
  obsConnected: boolean,
  switchToStopScene: boolean,
) {
  if (activeBroadcast) {
    await bestEffort('Ending the YouTube broadcast', () =>
      endBroadcast(activeBroadcast.broadcastId),
    )
  }

  const youtubeConfig = await getYouTubeConfig()
  const stopScene = youtubeConfig.stopSceneName
  if (switchToStopScene && stopScene && obsConnected) {
    await bestEffort('Switching to the stop scene', async () => {
      await switchScene(stopScene)
      broadcastOBSCurrentScene(stopScene)
    })
  }

  const streamingStatus = obsConnection.getStreamingStatus()
  broadcastOBSStreamingStatus(streamingStatus)
  setLiveStatus({
    isLive: false,
    broadcastId: null,
    broadcastUrl: null,
    title: null,
    startedAt: null,
    updatedAt: Date.now(),
  })

  // Clear cache so next query fetches fresh data
  clearActiveBroadcastCache()
}

/**
 * Stop a relay or camera stream, or what a cancelled start of one began:
 * OBS stops sending (relay), then FFmpeg finishes its files (the playlist's
 * EXT-X-ENDLIST) before the session ends. OBS or YouTube answering an error
 * does not keep the rest from running.
 */
async function stopEngineStream(source: StreamSource) {
  const activeBroadcast = getStreamSession()?.broadcastId
    ? await bestEffort('Reading the live broadcast', getActiveBroadcast)
    : null
  const obsConnected = obsConnection.getConnectionStatus().connected
  const relay = source === 'obs-relay'
  const stopObsSending = async () => {
    if (relay && obsConnected && obsConnection.getStreamingStatus().isStreaming)
      await stopStreaming()
  }

  if (isStreamEngineRunning()) await stopStreamEngine(stopObsSending)
  else await bestEffort('Stopping OBS', stopObsSending)
  await bestEffort('Closing the chapter log', stopChapterLog)
  if (getStreamSession()) {
    emitLiveEvent('stream.stopped')
    endStreamSession()
  }
  if (!relay) onCameraStreamChanged(false)

  await announceStopped(activeBroadcast, obsConnected, relay)
}

/**
 * The source of the relay or camera stream to stop: the engine's while it
 * runs, whatever the session says, else the session's (a start cancelled
 * before FFmpeg ran). Null: an OBS → YouTube stream, or none.
 */
function engineSourceToStop(): Exclude<StreamSource, 'obs-direct'> | null {
  const running = isStreamEngineRunning()
    ? getStreamEngineStatus().source
    : null
  const source = running ?? getStreamSession()?.source ?? null
  return source === 'obs-direct' ? null : source
}

/**
 * Stop the livestream
 * Handles the full flow: OBS stop (or Church Hub's FFmpeg), YouTube
 * broadcast end, scene switch
 * Broadcasts status via WebSocket so UI can display status
 */
export async function stopStream(): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const cancelled = await cancelStart()
    const engineSource = engineSourceToStop()
    if (engineSource) {
      await stopEngineStream(engineSource)
      return { success: true }
    }

    // Get the active broadcast BEFORE stopping OBS streaming
    const activeBroadcast = await getActiveBroadcast()

    // Only stop OBS streaming if OBS is connected (and, after a cancelled
    // start, only if it got as far as streaming)
    const obsStatus = obsConnection.getConnectionStatus()
    const obsSending =
      !cancelled || obsConnection.getStreamingStatus().isStreaming
    if (obsStatus.connected && obsSending) {
      await stopStreaming()
    }

    await stopChapterLog()

    if (getStreamSession()) {
      emitLiveEvent('stream.stopped')
      endStreamSession()
    }

    await announceStopped(activeBroadcast, obsStatus.connected, true)

    return { success: true }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Failed to stop stream'
    // The stream is over even when YouTube or OBS answered with an error.
    await stopStreamEngine()
    if (getStreamSession()) {
      emitLiveEvent('stream.stopped', { data: { error: errorMessage } })
      endStreamSession()
    }
    return { success: false, error: errorMessage }
  }
}

/**
 * Church Hub's FFmpeg kept failing mid-stream and gave up: the stream is
 * over. Webhooks hear it failed; the pages and YouTube that it ended.
 */
onStreamEngineGaveUp((error) => {
  const session = getStreamSession()
  if (!session) return
  void (async () => {
    const activeBroadcast = session.broadcastId
      ? await bestEffort('Reading the live broadcast', getActiveBroadcast)
      : null
    await bestEffort('Closing the chapter log', stopChapterLog)
    failStream(error)
    if (session.source === 'camera') onCameraStreamChanged(false)
    if (
      session.source === 'obs-relay' &&
      obsConnection.getStreamingStatus().isStreaming
    )
      await bestEffort('Stopping OBS', stopStreaming)
    await announceStopped(
      activeBroadcast,
      obsConnection.getConnectionStatus().connected,
      false,
    )
  })().catch((cleanupError) =>
    log('error', `Ending the failed stream: ${cleanupError}`),
  )
})

// OBS trying to stream here before the livestream is started: the page says so.
watchObsAttempts()

/**
 * Toggle the livestream
 * Starts if not live, stops if live
 */
export async function toggleStream(): Promise<{
  success: boolean
  error?: string
  action?: 'start' | 'stop'
}> {
  // OBS streaming to a Church Hub that isn't live yet is no livestream to stop.
  const obsIsLive =
    getStreamSourceConfig().source === 'obs-direct' &&
    obsConnection.getStreamingStatus().isStreaming

  if (obsIsLive || isStreamEngineRunning()) {
    const result = await stopStream()
    return { ...result, action: 'stop' }
  } else {
    const result = await startStream()
    return { ...result, action: 'start' }
  }
}

/**
 * Before the server exits: a relay or camera stream (it cannot outlive the
 * server) ends properly, its playlist closed and its YouTube broadcast
 * ended, within `limitMs`. OBS's own stream to YouTube goes on.
 */
export async function endEngineStreamBeforeExit(limitMs: number) {
  if (!pendingStart && !isStreamEngineRunning()) return
  log('info', 'Ending the stream before the server exits')
  await Promise.race([stopStream(), Bun.sleep(limitMs)])
}
