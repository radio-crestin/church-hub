// Must stay the first import: when started as the CoreMIDI warm-up helper
// (macOS, see service/midi/warmUpCoreMidi.ts) it exits before the server
// loads. A dedicated flag, because Bun's compiled binary ignores Node flags
// like `-e` and would re-run the whole server (the v0.1.60 regression).
import './service/midi/coreMidiWarmUpEntry'
// Also first: as the stdio MCP bridge (`--mcp`, service/mixing/mcp/stdio)
// it serves an agent and never starts the server.
import './service/mixing/mcp/stdio/mcpBridgeEntry'
// Also first: as a heavy job's helper (`--heavy-job`, service/heavy-work) it
// does that job and never starts the server.
import './service/heavy-work/helper/heavyJobEntry'
// Before anything that may load werift: see reflectMetadata.ts.
import './reflectMetadata'

import { exitWithParent, type ShutdownReason } from './utils/exitWithParent'
// PostHog client (errors + events) — initialised on import.
import {
  captureAppStarted,
  captureException as captureExceptionPostHog,
  shutdownPostHog,
} from './utils/posthog'

// Fire the boot heartbeat right after PostHog import. Filtering for
// `app_started` + `component:"server"` in the PostHog dashboard confirms
// the sidecar's outbound path is healthy after every release.
captureAppStarted()

import { execFileSync, execSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import process from 'node:process'

import { initializeDatabase } from './db'
import { runAsRequest } from './db/actingUser'
import { startCheckpoints } from './db/checkpoint/startCheckpoints'
import { closeDatabaseForExit } from './db/closeDatabaseForExit'
import { rebuildStaleSearchIndexes } from './db/rebuildStaleSearchIndexes'
import { releaseStartupCache } from './db/releaseStartupCache'
import { saveWaitingWrites } from './db/writeSoon'
import { maySave, saveInTurn } from './db/writeTurns'
import { createFetchHandler } from './http/createFetchHandler'
import { isLongRunningRequest } from './http/isLongRunningRequest'
import { isSlideRequest } from './http/isSlideRequest'
import { upsertSetting } from './service'
import { getOrCreateSystemToken } from './service/app-sessions'
import { startBackendStatusBroadcast } from './service/backend-status'
import {
  BACKGROUND_MEDIA_MAX_REQUEST_BODY_BYTES,
  seedDefaultBackgroundMedia,
} from './service/background-media'
import { startBackupScheduler } from './service/backup'
import {
  ensureRCCVExists,
  warmupSearchIndex as warmupBibleSearchIndex,
} from './service/bible'
import { clearHistory } from './service/bible-history'
import { startChatCleanup } from './service/chat'
import { startChatCloudBridge } from './service/chat-cloud'
import { startVideoPublisher } from './service/church-videos'
import { publishCloudBibles } from './service/cloud-bibles/publishCloudBibles'
import { syncCloudMediaIfChanged } from './service/cloud-media/syncCloudMedia'
import { followCountdown } from './service/countdown'
import { renewOpenSignIns } from './service/device-sign-ins'
import { closeDirectLink } from './service/direct-link'
import { stopHeavyJobs } from './service/heavy-work/runHeavyJob'
import { serviceLately } from './service/heavy-work/serviceLately'
import {
  goOnOnceShown,
  keepInterruptedSlide,
  leaveNothingInterrupted,
} from './service/interrupted-slide'
import {
  isLanAccessOn,
  openLanListeners,
  setLanServer,
} from './service/lan-access'
import { startLiveEvents } from './service/live-events'
import { openPcMesh } from './service/live-mesh/openPcMesh'
import { startLiveSync, stopLiveSync } from './service/live-sync'
import { startHlsUploader } from './service/livestream/hls'
import {
  initializeOBSAutoConnect,
  initializeOBSCallbacks,
} from './service/livestream/obs'
import { endEngineStreamBeforeExit } from './service/livestream/stream-control'
import { killOrphanedFfmpeg } from './service/livestream/stream-engine'
import { startVideoStateWatch } from './service/livestream/youtube/video-state/startVideoStateWatch'
import {
  initializeMIDI,
  setAllLEDs,
  setConnectionStatusCallback,
  setDevicesChangedCallback,
  setLED,
  setMessageCallback,
  shutdownMIDI,
} from './service/midi'
import { handleMIDIShortcut, loadMIDIShortcuts } from './service/midi/shortcuts'
import { startMixing } from './service/mixing'
import { startAnalysis } from './service/mixing/analysis'
import { onRecordingLive } from './service/mixing/recordings/live/recordingLive'
import { killAllTerminals, startTerminals } from './service/mixing/terminals'
import {
  initializeMusicPlayer,
  shutdownMusicPlayer,
} from './service/music-player'
import { wireMusicPlayer } from './service/music-player/wireMusicPlayer'
import { startNotificationCleanup } from './service/notifications'
import {
  setOnScheduleStepPresentedCallback,
  setScheduleBackgroundResolver,
  setScheduleCountdownResolver,
  stopPresentation,
} from './service/presentation'
import { startVerseLoop } from './service/presentation/verse-loop'
import { startProposalCleanup } from './service/proposals'
import {
  applyRemoteAccess,
  closeRemoteAccess,
  registerRemoteAccessListener,
} from './service/remote-access'
import {
  cueMusicForStep,
  followStartDays,
  startAppStartSchedule,
  stepBackground,
  stepCountdown,
} from './service/schedule-automation'
import { startShareOnScreens } from './service/screen-share/followShareOnScreens'
import { startSharedScreens } from './service/shared-screens'
import {
  startFeaturedSourcesRefresh,
  startPublicationSync,
  startSongUpdates,
} from './service/song-sources'
import { warmupSearchIndex as warmupSongsSearchIndex } from './service/songs'
import { startSyncScheduler } from './service/sync'
import { setCloudSyncFollowUp } from './service/sync/cloud/runCloudSyncCycle'
import { startWebPages } from './service/web-pages'
import { startWebhooks } from './service/webhooks'
import { startBootServer } from './utils/bootServer'
import {
  type BootPhase,
  setBootFailed,
  setBootFirstRun,
  setBootPhase,
  setBootProgress,
  setBootReady,
  setBootStep,
} from './utils/bootState'
import { logToFile } from './utils/fileLogger'
import { isPortFree } from './utils/isPortFree'
import { getListenHost } from './utils/listenHost'
import { setLogSink } from './utils/logger'
import { beginInTurn } from './utils/nextTurn'
import { getDatabasePath } from './utils/paths'
import { peerAddress } from './utils/peerAddress'
import { reportError } from './utils/reportError'
import { reportRequestError } from './utils/reportRequestError'
import { setRequestPeer } from './utils/request-peer'
import { getServerPort } from './utils/serverPort'
import { nameWork, watchStalls } from './utils/stallWatch'
import {
  broadcastMIDIConnectionStatus,
  broadcastMIDIDevices,
  broadcastMIDIMessage,
  broadcastRecordingLive,
  handleWebSocketClose,
  handleWebSocketMessage,
  handleWebSocketOpen,
  setMIDIMessageHandler,
  type WebSocketData,
} from './websocket'
import {
  sendHeldMessages,
  WEBSOCKET_BACKPRESSURE_LIMIT,
} from './websocket/sendToClient'

// Startup timing helper
const startupStart = performance.now()
const logTiming = (label: string, start: number) => {
  // biome-ignore lint/suspicious/noConsole: Startup timing logs
  console.log(`[startup] ${label}: ${(performance.now() - start).toFixed(1)}ms`)
}

/**
 * Starts Bun.serve with retry logic for EADDRINUSE errors.
 * Handles ghost PIDs on Windows where the OS needs time to release the port.
 */
async function serveWithRetry<T>(
  options: Parameters<typeof Bun.serve<T>>[0],
  maxRetries = 10,
  delayMs = 1000,
): Promise<ReturnType<typeof Bun.serve<T>>> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return Bun.serve<T>(options)
    } catch (error) {
      const isPortConflict =
        error instanceof Error &&
        (('code' in error &&
          (error as NodeJS.ErrnoException).code === 'EADDRINUSE') ||
          error.message?.includes('Is port'))

      if (isPortConflict && attempt < maxRetries) {
        // biome-ignore lint/suspicious/noConsole: Startup retry logging
        console.log(
          `[startup] Port in use, retrying in ${delayMs}ms... (${attempt}/${maxRetries})`,
        )
        await new Promise((r) => setTimeout(r, delayMs))
        continue
      }
      throw error
    }
  }
  // Unreachable, but TypeScript needs it
  throw new Error('serveWithRetry: exhausted retries')
}

/**
 * Waits for a port to become available, retrying up to maxRetries times.
 * Handles ghost PIDs on Windows where the process is gone but the binding lingers.
 */
async function waitForPortAvailable(
  port: number,
  maxRetries = 6,
  delayMs = 500,
): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    if (await isPortFree(port)) return
    // biome-ignore lint/suspicious/noConsole: Startup info
    console.log(
      `[startup] Port ${port} still in use, waiting... (${attempt}/${maxRetries})`,
    )
    await new Promise((r) => setTimeout(r, delayMs))
  }
}

/**
 * Kills any process listening on the specified port
 * Uses execFileSync for safety (no shell interpolation)
 */
function killProcessOnPort(port: number): void {
  const platform = process.platform
  const portStr = String(port)

  try {
    if (platform === 'darwin' || platform === 'linux') {
      // macOS/Linux: the process LISTENING on the port, as on Windows. A bare
      // `lsof -ti :port` also lists every client connected to it (the desktop
      // shell, a test polling it), which were killed with it.
      // Using execFileSync with args array prevents shell injection
      const result = execFileSync(
        'lsof',
        ['-ti', `tcp:${portStr}`, '-sTCP:LISTEN'],
        { encoding: 'utf-8' },
      ).trim()
      if (result) {
        const pids = result.split('\n').filter(Boolean)
        for (const pid of pids) {
          if (/^\d+$/.test(pid) && Number(pid) !== process.pid) {
            try {
              execFileSync('kill', ['-9', pid])
              // biome-ignore lint/suspicious/noConsole: Startup info
              console.log(`[startup] Killed process ${pid} on port ${portStr}`)
            } catch {
              // Process might have already exited
            }
          }
        }
      }
    } else if (platform === 'win32') {
      // Windows: Find PID using netstat and kill with taskkill
      // Note: netstat requires shell piping, but we sanitize the port number
      const result = execSync(
        `netstat -ano | findstr :${portStr} | findstr LISTENING`,
        { encoding: 'utf-8' },
      ).trim()
      if (result) {
        const lines = result.split('\n').filter(Boolean)
        const pids = new Set<string>()
        for (const line of lines) {
          const parts = line.trim().split(/\s+/)
          const pid = parts[parts.length - 1]
          if (pid && /^\d+$/.test(pid)) {
            pids.add(pid)
          }
        }
        for (const pid of pids) {
          try {
            execFileSync('taskkill', ['/F', '/PID', pid])
            // biome-ignore lint/suspicious/noConsole: Startup info
            console.log(`[startup] Killed process ${pid} on port ${portStr}`)
          } catch {
            // Process might have already exited
          }
        }
      }
    }
  } catch {
    // No process found on port or command failed - that's fine
  }
}

async function main() {
  // biome-ignore lint/suspicious/noConsole: Startup timing logs
  console.log('[startup] === Server Starting ===')
  setLogSink((namespace, level, message) =>
    logToFile(namespace, level === 'warning' ? 'warn' : 'error', message),
  )

  // Before anything else: the boot server holds the port from the start, and
  // a first boot (or a failed one, which stays up) can last a long time. A
  // shell that is gone by then must not leave the sidecar holding it.
  process.on('SIGINT', () => shutdown('closed'))
  // The computer going off, in the middle of a service or not.
  process.on('SIGTERM', () => shutdown('interrupted'))
  exitWithParent(shutdown)

  // A stale server on the port (a crashed run) is killed first. The kill
  // looks it up with lsof/netstat (slow on Windows), so only when it is held.
  const serverPort = getServerPort()
  // Before anything binds or creates the database: whether this install
  // listens on the network (an existing one, whose database is there, does).
  isLanAccessOn()
  let t = performance.now()
  if (!(await isPortFree(serverPort))) {
    killProcessOnPort(serverPort)
    await waitForPortAvailable(serverPort)
  }
  logTiming('port_check', t)

  // Bind the port at once with the boot server (in a worker thread), so the
  // window's loading page reads each step from /health while the heavy init
  // below runs. If any init step throws, the boot server stays up reporting
  // the failure via /health instead of the process dying silently.
  const firstRun = !existsSync(getDatabasePath())
  setBootFirstRun(firstRun)
  t = performance.now()
  const bootServer = await startBootServer(serverPort)
  logTiming('boot_server_start', t)
  // biome-ignore lint/suspicious/noConsole: Startup logging
  console.log(
    `[startup] Boot server listening on ${serverPort} — serving /health while initializing`,
  )

  let bootPhase: BootPhase = 'starting'
  try {
    // Initialize database (Drizzle ORM wrapper) and run migrations
    bootPhase = 'migrating'
    setBootPhase('migrating')
    setBootStep('database')
    t = performance.now()
    await initializeDatabase()
    logTiming('database_init', t)
    // A new database: its first admin is walked through the onboarding.
    // Existing installs never get the key, so they never see it.
    if (firstRun) {
      upsertSetting('app_settings', {
        key: 'onboarding_pending',
        value: 'true',
      })
    }

    bootPhase = 'indexing'
    setBootPhase('indexing')
    setBootStep('search')
    await runFtsRebuild()

    bootPhase = 'finalizing'
    setBootPhase('finalizing')
    setBootStep('finishing')
    await runFinalizeBoot()
  } catch (bootErr) {
    // Surface the failure to PostHog + log file and keep the boot server up so
    // the client reads the real reason from /health (with a report action)
    // rather than spinning forever. Do NOT exit: a hard exit would leave the
    // shell with a connection-refused loop and no diagnostics.
    setBootFailed(bootPhase, bootErr)
    return
  }

  // Heavy init done — hand the port off from the boot server to the real one.
  // Await the stop so the socket is fully released before we rebind (serveWithRetry
  // also retries EADDRINUSE as a belt-and-braces guard against a lingering bind).
  await bootServer.stop()

  await startRealServer()

  // Start the automatic Google Drive backup scheduler (no-op unless enabled).
  startBackupScheduler()

  // Start the Drive library sync scheduler (no-op unless sync is enabled).
  // Also performs the on-startup "import changes made elsewhere" sync.
  // After each cloud sync, the church's Bibles go up for its phones to read
  // with this PC off, and the gallery and the church's storage are made the
  // same (uploads both ways, deletes).
  setCloudSyncFollowUp(async () => {
    await publishCloudBibles()
    await syncCloudMediaIfChanged()
  })
  startSyncScheduler()

  // Phones and browsers follow the PC's slides through the backend, and the
  // PC holds the live state while it is on (T-3044); over WebRTC too, the
  // PC the hub of its church's devices online.
  startLiveSync({ openMesh: openPcMesh })

  // Webhooks and each livestream's metadata/events.jsonl hear what the
  // screens show, and when the stream and OBS's scene change.
  startLiveEvents()
  startWebPages()
  startShareOnScreens()
  // Each livestream with video there gets its watch address on the hub.
  // First, so it reads where a crash left them before the uploads resume.
  startVideoPublisher()
  // Each livestream's HLS, subtitles and events go to the S3 bucket while
  // HLS & S3 is on.
  startHlsUploader()
  // Pages show how the livestream's video does on YouTube, by its own word.
  startVideoStateWatch()
  startWebhooks()

  // Pages learn at once when the sync service or the relay goes down or
  // comes back (the quiet "not synced" indicator).
  startBackendStatusBroadcast()

  // Keep the categories published to the user's S3 bucket up to date
  // (no-op until a bucket and a published category exist).
  startPublicationSync()

  // Read the song sources Church Hub offers (its featured list) from the
  // cloud; offline, the last list read or the installer's stays in use.
  startFeaturedSourcesRefresh()

  // Check the song sources for new songs (and add them, when updating songs
  // automatically) in a helper process, a bit after start.
  startSongUpdates()

  // Drop notifications older than 60 days, now and daily.
  startNotificationCleanup()

  // Drop chat messages older than 30 days, now and daily.
  startChatCleanup()

  // Keep the chat and the church's encrypted cloud log the same (CH-246):
  // members chat on with this computer off.
  startChatCloudBridge()

  // Drop proposals past their service day, now and hourly.
  startProposalCleanup()

  // Keep the database's journal small, apart from the server's own saves.
  startCheckpoints(serviceLately)
}

/**
 * Rebuilds the full-text search indexes when they're out of sync with their
 * source tables. Extracted from {@link main} so boot failures can be attributed
 * to the `indexing` phase. Individual rebuild errors are non-fatal (logged) so a
 * single corrupt index doesn't block the whole server from coming up.
 */
async function runFtsRebuild(): Promise<void> {
  const t = performance.now()
  rebuildStaleSearchIndexes(setBootProgress)
  logTiming('fts_rebuild', t)
}

/**
 * Final pre-serve work: reset presentation state, ensure a fallback Bible
 * exists, add the bundled default backgrounds to the gallery, mint the
 * system token and wire OBS callbacks. Extracted from {@link main} so a
 * throw here is attributed to the `finalizing` phase.
 */
async function runFinalizeBoot(): Promise<void> {
  // Clear the displayed slide on startup to ensure a clean state; one a crash
  // left there is remembered, so nothing takes the screens by itself.
  let t = performance.now()
  keepInterruptedSlide()
  stopPresentation()
  logTiming('clear_presentation', t)

  // Seed RCCV Bible translation if no translations exist (fallback if fixtures weren't loaded)
  t = performance.now()
  await ensureRCCVExists()
  logTiming('ensure_rccv_exists', t)

  // Add the backgrounds shipped with the app to the media gallery (once per
  // install; a default the user deletes is not added back)
  t = performance.now()
  await seedDefaultBackgroundMedia()
  logTiming('seed_default_background_media', t)

  // Sign-ins that crossed the church network before it was encrypted
  renewOpenSignIns()

  // Initialize system API token
  t = performance.now()
  const { token: systemToken, isNew: isNewToken } =
    await getOrCreateSystemToken()
  logTiming('init_system_token', t)
  if (isNewToken && systemToken) {
    // biome-ignore lint/suspicious/noConsole: Important system message that must be displayed
    console.log('========================================')
    // biome-ignore lint/suspicious/noConsole: Important system message that must be displayed
    console.log('SYSTEM API TOKEN GENERATED')
    // biome-ignore lint/suspicious/noConsole: Important system message that must be displayed
    console.log('Save this token - it will only be shown once:')
    // biome-ignore lint/suspicious/noConsole: Important system message that must be displayed
    console.log(systemToken)
    // biome-ignore lint/suspicious/noConsole: Important system message that must be displayed
    console.log('========================================')
  }

  // Wire up OBS callbacks to WebSocket broadcasts
  t = performance.now()
  initializeOBSCallbacks()
  logTiming('init_obs_callbacks', t)

  // A stream FFmpeg the last run left (a force quit) stops streaming now.
  killOrphanedFfmpeg()
}

/**
 * Binds the full application server (all API routes, WebSocket, MIDI/OBS/music
 * wiring) on the real port and flips boot state to `ready`. Runs only after the
 * boot server has been stopped, so there's no double-bind on the port.
 */
async function startRealServer(): Promise<void> {
  // Note: MIDI initialization is deferred to after server starts

  let t = performance.now()

  // A looping Bible slideshow moves on by itself, wherever the operator is.
  startVerseLoop()

  // A countdown on the screens does what was chosen for its zero.
  followCountdown()

  // Global error handlers to catch unhandled errors. reportError writes to
  // BOTH the on-disk log and PostHog so a fatal is never console-only.
  process.on('uncaughtException', (error) => {
    // biome-ignore lint/suspicious/noConsole: error logging
    console.error('[FATAL] Uncaught Exception:', error)
    reportError(error, 'uncaughtException')
  })
  process.on('unhandledRejection', (reason) => {
    // biome-ignore lint/suspicious/noConsole: error logging
    console.error('[FATAL] Unhandled Promise Rejection:', reason)
    reportError(reason, 'unhandledRejection')
  })

  const serveOptions: Parameters<typeof Bun.serve<WebSocketData>>[0] = {
    port: getServerPort(),
    hostname: getListenHost(),
    reusePort: true,
    // Bun's 128 MiB default would reject background video uploads (up to
    // 1 GiB) with a bare 413 before the route runs. Uploads are streamed to
    // disk and the route enforces the real per-kind limits itself.
    maxRequestBodySize: BACKGROUND_MEDIA_MAX_REQUEST_BODY_BYTES,
    error(error) {
      // biome-ignore lint/suspicious/noConsole: error logging
      console.error('[SERVER ERROR] Fetch handler error:', error)

      reportRequestError(error, 500)

      return new Response(
        JSON.stringify({
          error:
            error instanceof Error ? error.message : 'Internal server error',
        }),
        {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        },
      )
    },
    fetch: createFetchHandler(),
    websocket: {
      open: handleWebSocketOpen,
      message: handleWebSocketMessage,
      close: handleWebSocketClose,
      // A slow client is held at the limit and catches up when it drains
      drain: sendHeldMessages,
      backpressureLimit: WEBSOCKET_BACKPRESSURE_LIMIT,
    },
  }
  // Each request has its own actor: the user its changes are stamped with.
  const handleRequest = serveOptions.fetch
  serveOptions.fetch = function (req, server) {
    // A backup or an import may send nothing for minutes before it answers.
    if (isLongRunningRequest(req)) server.timeout(req, 0)
    // Asked now: once its page is gone, a request that waited its turn has no
    // address, and what only this machine may do would be refused.
    setRequestPeer(req, peerAddress(req, server))
    const { pathname } = new URL(req.url)
    const answer = async () => {
      const ended = nameWork(`${req.method} ${pathname}`)
      try {
        return await runAsRequest(() => handleRequest.call(this, req, server))
      } finally {
        ended()
      }
    }
    if (isSlideRequest(pathname)) return answer()
    const isSave = maySave(req.method)
    return beginInTurn(isSave).then(() =>
      isSave ? saveInTurn(answer) : answer(),
    )
  }
  const server = await serveWithRetry<WebSocketData>(serveOptions)
  setLanServer({
    hostname: serveOptions.hostname ?? '0.0.0.0',
    serveOn: (hostname, port, tls) =>
      Bun.serve<WebSocketData>({
        ...serveOptions,
        hostname,
        port,
        ...(tls && { tls }),
      }).port as number,
  })
  if (isLanAccessOn()) openLanListeners()
  // The phones' WebRTC tunnel reaches the server here (service/remote-access).
  const remoteAccessListener = Bun.serve<WebSocketData>({
    ...serveOptions,
    port: 0,
    hostname: '127.0.0.1',
    // A slow phone takes nothing of a large file for a while: its link's end
    // is what stops the request, never a wait.
    idleTimeout: 0,
  })
  registerRemoteAccessListener(remoteAccessListener.port as number)
  void applyRemoteAccess()
  startSharedScreens()

  watchStalls()

  logTiming('bun_server_bind', t)

  // biome-ignore lint/suspicious/noConsole: <>
  console.log(`Bun server running at ${server.url}`)

  // Start permanent OBS connection if auto-connect is enabled
  // This must be done AFTER the WebSocket server starts so clients can receive status broadcasts
  t = performance.now()
  initializeOBSAutoConnect()
  logTiming('init_obs_auto_connect', t)

  // Initialize MIDI service (deferred to after server is ready for faster /ping
  // response). Not awaited: on macOS it first warms up CoreMIDI in a helper.
  t = performance.now()
  void initializeMIDI()
  logTiming('init_midi', t)

  // Mixing: a recording's levels reach the pages watching them; this
  // computer's console connects again (not awaited: it may not answer yet).
  onRecordingLive(broadcastRecordingLive)
  void startMixing()
  startAnalysis()
  startTerminals()

  // Load MIDI shortcuts configuration from database
  t = performance.now()
  loadMIDIShortcuts()
  logTiming('load_midi_shortcuts', t)

  // Wire up MIDI message callback - execute actions directly on server, then broadcast for LED feedback
  setMessageCallback(async (message) => {
    // Execute any mapped shortcut action directly on the server
    await handleMIDIShortcut(message)
    // Still broadcast for client LED feedback
    broadcastMIDIMessage(message)
  })

  // Wire up MIDI connection status callback to WebSocket broadcast
  setConnectionStatusCallback((status) => {
    broadcastMIDIConnectionStatus(status)
  })

  // Wire up MIDI devices changed callback to WebSocket broadcast
  // This is called when devices reconnect so clients can update their device lists
  setDevicesChangedCallback((devices) => {
    broadcastMIDIDevices({
      inputs: devices.inputs.map((device) => ({ ...device, type: 'input' })),
      outputs: devices.outputs.map((device) => ({ ...device, type: 'output' })),
    })
  })

  // Wire up MIDI WebSocket message handler for LED control
  setMIDIMessageHandler((type, payload) => {
    if (type === 'midi_set_led') {
      const { note, on } = payload as { note: number; on: boolean }
      setLED(note, on)
    } else if (type === 'midi_set_all_leds') {
      const { ledStates } = payload as {
        ledStates: Array<{ note: number; on: boolean }>
      }
      setAllLEDs(ledStates)
    }
  })

  wireMusicPlayer()

  // A presentation's music item starts as the step after it goes up
  setOnScheduleStepPresentedCallback((scheduleId, stepIndex) => {
    cueMusicForStep(scheduleId, stepIndex).catch((error) => {
      // biome-ignore lint/suspicious/noConsole: Server-side logging
      console.error(`[schedule-automation] Music did not start: ${error}`)
    })
  })

  // A presentation's steps show the background video set before them
  setScheduleBackgroundResolver(stepBackground)

  // and the countdown set to stay over them
  setScheduleCountdownResolver(stepCountdown)

  // Initialize Music Player service in background (audio server may take time to become available)
  initializeMusicPlayer().then((available) => {
    if (available) {
      // biome-ignore lint/suspicious/noConsole: Startup timing logs
      console.log('[startup] Music player initialized successfully')
    }
  })

  // Flip boot state to ready — /health now reports `ready:true` and the client
  // transitions from the boot progress screen into the app.
  setBootReady()

  // The presentation marked "start when Church Hub starts", if any. What is
  // shown after it means an interrupted service goes on.
  void startAppStartSchedule()
    .then(goOnOnceShown)
    // Then those whose day and time have come, now and while the app runs.
    .then(followStartDays)

  // biome-ignore lint/suspicious/noConsole: Startup timing logs
  console.log(
    `[startup] === Server Ready (total: ${(performance.now() - startupStart).toFixed(1)}ms) ===`,
  )

  // Load the search vocabularies (the typo lookup, up to a second or two on
  // a large library) once the app is up, not on the boot screen, so the
  // first search is already fast. All in steps, so a projection opening now
  // is not held behind them.
  setTimeout(async () => {
    const warmupStart = performance.now()
    await warmupBibleSearchIndex()
    await warmupSongsSearchIndex()
    logTiming('fts_warmup', warmupStart)
    const releaseStart = performance.now()
    releaseStartupCache()
    logTiming('release_startup_cache', releaseStart)
  }, 0)
}

/**
 * Graceful shutdown: on a signal, or when the desktop shell that started this
 * sidecar is gone. A failed cleanup step must not keep the process (and its
 * port) alive: closing throws "database is locked" while prepared
 * statements are alive, which left the server running (T-149).
 */
const STREAM_STOP_ON_EXIT_MS = 10_000
let shuttingDown = false
async function shutdown(reason: ShutdownReason) {
  if (shuttingDown) return
  shuttingDown = true
  stopHeavyJobs()
  // At once: a relay or camera stream ends properly (its playlist closed, its
  // YouTube broadcast ended; the shell waits for it, src/server.rs), the PC
  // lets the live state go, so a browser can present, and closes its room,
  // so phones run the church themselves.
  await Promise.all([
    endEngineStreamBeforeExit(STREAM_STOP_ON_EXIT_MS),
    stopLiveSync(),
    closeRemoteAccess(),
    closeDirectLink(),
    killAllTerminals(),
  ])
  try {
    if (reason === 'closed') leaveNothingInterrupted()
    clearHistory()
    shutdownMusicPlayer()
    shutdownMIDI()
    saveWaitingWrites()
    closeDatabaseForExit()
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: Shutdown failure for the logs
    console.error('[shutdown] Cleanup failed, exiting anyway:', error)
    captureExceptionPostHog(error, { stage: 'shutdown' })
    process.exitCode = 1
  }
  await shutdownPostHog()
  process.exit()
}

main().catch((error) => {
  // biome-ignore lint/suspicious/noConsole: Need to log startup errors
  console.error('Server failed to start:', error)
  process.exit(1)
})
