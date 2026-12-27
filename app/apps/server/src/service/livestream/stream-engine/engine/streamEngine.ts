import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

import type { EngineJob } from './engineJob'
import { createLogger } from '../../../../utils/logger'
import { forgetObsAttempts, obsAttemptProblem } from '../obs-relay/obsAttempts'
import {
  onRelayConnected,
  onRelayDropped,
  readRelayLine,
  relayProblem,
  resetRelayProblem,
} from '../obs-relay/relayProblem'
import { appendEndList } from '../outputs/appendEndList'
import { HLS_PLAYLIST } from '../outputs/teeOutputArgs'
import { ffmpegLogLevel } from '../process/ffmpegLogLevel'
import type { FfmpegProgress } from '../process/parseProgress'
import { type FfmpegProcess, spawnFfmpeg } from '../process/spawnFfmpeg'
import type { StreamEngineStatus } from '../types'

const logger = createLogger('stream-engine')

/** How long a stop waits for FFmpeg to close its files (the playlist's end). */
const STOP_GRACE_MS = 10_000
/** Restarts after a crash: 1, 2, 4, 8, 16 s apart, then it gives up. */
const MAX_FAILURES = 5
/** A run this long was healthy: its crash starts the count anew. */
const HEALTHY_MS = 60_000
const FIRST_FRAMES_MS = 20_000
const SETTLE_MS = 1_000

const IDLE: StreamEngineStatus = {
  running: false,
  source: null,
  encoder: null,
  receiving: false,
  youtube: false,
  fps: null,
  restarts: 0,
  error: null,
  problem: null,
}

let job: EngineJob | null = null
let proc: FfmpegProcess | null = null
let status: StreamEngineStatus = { ...IDLE }
let starting = false
let stopping = false
let failures = 0
let runStartedAt = 0
let lastError: string | null = null
let onFrames: (() => void) | null = null
let respawnTimer: ReturnType<typeof setTimeout> | null = null
let stoppingNow: Promise<void> | null = null
/** A restart asked for (its inputs changed), not a crash: it starts again at once and counts no failure. */
let restartAsked = false
/** Looking for why a stream ended by itself: it opens the devices, so a new start ends it first. */
let problemSearch: { abort: () => void; ended: Promise<void> } | null = null
const gaveUpListeners = new Set<(error: string) => void>()

/** The relay or camera stream now, for the livestream page. */
export function getStreamEngineStatus(): StreamEngineStatus {
  const problem = job
    ? job.source === 'obs-relay'
      ? relayProblem()
      : null
    : (status.problem ?? obsAttemptProblem())
  return { ...status, problem }
}

/** Whether a relay or camera stream runs. */
export function isStreamEngineRunning(): boolean {
  return job !== null
}

/** Calls `listener` when FFmpeg keeps failing and the engine gives up. */
export function onStreamEngineGaveUp(
  listener: (error: string) => void,
): () => void {
  gaveUpListeners.add(listener)
  return () => gaveUpListeners.delete(listener)
}

/** What FFmpeg says, without its `[context @ 0x…] [level]` prefixes. */
const messageOf = (line: string) => line.replace(/^(\[[^\]]*\]\s*)+/, '').trim()

/** OBS stopping its stream reads as an error to FFmpeg: it is the usual end. */
const isRelayInputEnd = (line: string) =>
  job?.source === 'obs-relay' && /Error during demuxing/.test(line)

function handleLine(line: string) {
  const level = isRelayInputEnd(line) ? 'verbose' : ffmpegLogLevel(line)
  logger[level](`ffmpeg: ${line}`)
  if (level === 'error') lastError = messageOf(line)
  if (job?.source !== 'obs-relay') return
  readRelayLine(line)
  if (/\bInput #0\b/.test(line)) {
    status.receiving = true
    onRelayConnected()
    logger.info('OBS is connected: relaying its stream')
  }
}

function handleProgress(progress: FfmpegProgress) {
  status.fps = progress.fps
  if (progress.frame > 0) {
    status.receiving = true
    onFrames?.()
  }
}

function spawn(append: boolean): FfmpegProcess {
  const current = job as EngineJob
  mkdirSync(current.hlsDir, { recursive: true })
  lastError = null
  status.receiving = false
  runStartedAt = Date.now()
  const started = spawnFfmpeg({
    args: current.args(append),
    cwd: current.hlsDir,
    secrets: current.secrets,
    onLine: handleLine,
    onProgress: handleProgress,
  })
  proc = started
  void started.exited.then((code) => handleExit(started, code))
  return started
}

/**
 * A restart: the same HLS playlist goes on (numbering on, a discontinuity).
 * One that cannot even start FFmpeg ends the stream.
 */
function respawn() {
  respawnTimer = null
  if (!job || stopping || proc) return
  status.restarts++
  try {
    spawn(existsSync(join(job.hlsDir, HLS_PLAYLIST)))
  } catch (error) {
    giveUp(error instanceof Error ? error.message : String(error))
  }
}

function giveUp(reason: string) {
  logger.error(`The stream's FFmpeg keeps failing, stopped: ${reason}`)
  const ended = job
  job = null
  // The page still says which stream stopped, and why.
  status = { ...IDLE, source: ended?.source ?? null, error: reason }
  if (ended) appendEndList(ended.hlsDir)
  if (ended?.findProblem) searchProblem(ended.findProblem)
  for (const listener of gaveUpListeners) listener(reason)
}

/** Finds why the stream just ended; the status says it, unless another stream or setting replaced it. */
function searchProblem(find: NonNullable<EngineJob['findProblem']>) {
  const stopped = status
  const search = new AbortController()
  const ended = find(search.signal)
    .then((problem) => {
      stopped.problem = problem
    })
    .catch((error) => logger.warning(`Why it stopped is not known: ${error}`))
  problemSearch = { abort: () => search.abort(), ended }
}

/** Ends a search for an earlier stream's problem, so its devices are free. */
export async function endProblemSearch(): Promise<void> {
  problemSearch?.abort()
  await problemSearch?.ended
  problemSearch = null
}

/** The stream's source or its settings changed: an earlier stream's error is over. */
export function clearStreamEngineError(): void {
  if (!job) status = { ...IDLE }
}

function handleExit(ended: FfmpegProcess, code: number) {
  if (proc !== ended) return
  proc = null
  status.receiving = false
  status.fps = null
  if (!job || starting || stopping) return
  if (restartAsked) {
    restartAsked = false
    respawn()
    return
  }
  if (job.source === 'obs-relay' && code === 0) {
    logger.info('OBS stopped sending: listening for it again')
    onRelayDropped()
    respawn()
    return
  }
  if (Date.now() - runStartedAt > HEALTHY_MS) failures = 0
  failures++
  const reason = lastError ?? `FFmpeg exited with code ${code}`
  status.error = reason
  if (failures > MAX_FAILURES) {
    giveUp(reason)
    return
  }
  const delayMs = 1000 * 2 ** (failures - 1)
  logger.warning(
    `FFmpeg stopped (${reason}): starting it again in ${delayMs / 1000} s (${failures}/${MAX_FAILURES})`,
  )
  respawnTimer = setTimeout(respawn, delayMs)
}

/**
 * Resolves once the camera gives frames; rejects if FFmpeg ends first. Each
 * attempt clears only its own frame listener: an earlier attempt's FFmpeg
 * ending late must not silence the next one's.
 */
function firstFrames(started: FfmpegProcess): Promise<void> {
  return new Promise((resolve, reject) => {
    const framesCame = () => {
      done()
      resolve()
    }
    const done = () => {
      clearTimeout(timer)
      if (onFrames === framesCame) onFrames = null
    }
    const timer = setTimeout(() => {
      done()
      started.kill()
      reject(
        new Error(`The camera gave no picture in ${FIRST_FRAMES_MS / 1000} s`),
      )
    }, FIRST_FRAMES_MS)
    onFrames = framesCame
    void started.exited.then(() => {
      done()
      reject(new Error(lastError ?? 'FFmpeg stopped at once'))
    })
  })
}

/** Resolves if the relay's listener is still up after a moment. */
async function settled(started: FfmpegProcess): Promise<void> {
  const exited = await Promise.race([
    started.exited.then(() => true),
    Bun.sleep(SETTLE_MS).then(() => false),
  ])
  if (exited) throw new Error(lastError ?? 'FFmpeg stopped at once')
}

/**
 * Starts a relay or camera stream's FFmpeg. Resolves once it runs (the
 * camera gives frames; the relay listens); throws, the engine idle again,
 * if it does not. From then on a crash restarts it, and a lasting one ends
 * the stream (onStreamEngineGaveUp).
 */
export async function startStreamEngine(next: EngineJob): Promise<void> {
  if (job) throw new Error('A relay or camera stream already runs')
  job = next
  starting = true
  stopping = false
  failures = 0
  restartAsked = false
  resetRelayProblem()
  forgetObsAttempts()
  status = {
    ...IDLE,
    running: true,
    source: next.source,
    encoder: next.encoder,
    youtube: next.youtubeUrl !== null,
  }
  try {
    const started = spawn(false)
    await (next.source === 'camera' ? firstFrames(started) : settled(started))
    logger.info(
      `${next.source === 'camera' ? 'Camera' : 'Relay'} stream started (${next.encoder}${next.youtubeUrl ? ', YouTube and HLS' : ', HLS only'})`,
    )
  } catch (error) {
    job = null
    proc?.kill()
    // It lets go of its camera only then: the next attempt opens it again.
    await proc?.exited
    status = {
      ...IDLE,
      error: String(error instanceof Error ? error.message : error),
    }
    throw error
  } finally {
    starting = false
  }
}

/**
 * Starts the running stream's FFmpeg again at once, its arguments read anew (the broadcast mix came or went as
 * its sound): the same HLS goes on, and no failure is counted. Nothing happens while it starts or stops.
 */
export function restartStreamEngine(why: string): void {
  if (!job || !proc || starting || stopping) return
  logger.info(`Restarting the stream's FFmpeg: ${why}`)
  restartAsked = true
  proc.kill()
}

/**
 * Ends the stream: `beforeStop` first, best effort (OBS stops sending, so
 * the relay's input ends by itself), then FFmpeg is asked to finish (killed
 * after 10 s), and the playlist gets its EXT-X-ENDLIST. A start under way
 * (its FFmpeg waiting for frames) is stopped too. Stops asked for while one
 * runs share it.
 */
export function stopStreamEngine(
  beforeStop?: () => Promise<void>,
): Promise<void> {
  if (!job) return Promise.resolve()
  stoppingNow ??= stopNow(job, beforeStop).finally(() => {
    stoppingNow = null
  })
  return stoppingNow
}

async function stopNow(
  current: EngineJob,
  beforeStop?: () => Promise<void>,
): Promise<void> {
  stopping = true
  if (respawnTimer) clearTimeout(respawnTimer)
  respawnTimer = null
  try {
    await beforeStop?.()
  } catch (error) {
    logger.warning(
      `Stopping anyway after: ${error instanceof Error ? error.message : error}`,
    )
  }
  const running = proc
  if (running) await running.stop(status.receiving ? STOP_GRACE_MS : 0)
  appendEndList(current.hlsDir)
  job = null
  proc = null
  status = { ...IDLE }
  stopping = false
  logger.info('Relay or camera stream stopped')
}
