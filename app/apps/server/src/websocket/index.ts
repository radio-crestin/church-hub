import type { ServerWebSocket } from 'bun'

import { guardCommand } from './guardCommand'
import { forgetScreenSize, reportScreenSize, screenSizes } from './screenSizes'
import { sendFrame, sendToClient } from './sendToClient'
import { SCREEN_VIEWERS, sendWhereHeld } from './sendWhereHeld'
import type { SocketCredentials } from './socketAuth'
import {
  closeStreamSocket,
  openStreamSocket,
  sendSceneOfStream,
  sendStreamView,
  sendToStreamScreens,
  streamSocketMessage,
} from './streamSockets'
import { LIVESTREAM_VIEWERS } from '../routes/livestream-permissions'
import type { BackendStatus } from '../service/backend-status'
import type { BackupJob } from '../service/backup/progress/types'
import type { HlsUploadStatus } from '../service/livestream/hls/upload/types'
import type { CaptureProblem } from '../service/livestream/stream-engine/types'
import type { YouTubeVideoStatus } from '../service/livestream/youtube/video-state/types'
import { syncBroadcastMeters } from '../service/mixing/broadcast/meters/syncBroadcastMeters'
import {
  countTimelinesWith,
  timelinesChanged,
} from '../service/mixing/changes/watch/watchers'
import { syncHostFxMeters } from '../service/mixing/hostfx/meters/syncHostFxMeters'
import { syncConsoleMeters } from '../service/mixing/meters/consoleMeters'
import { isMeterStrip } from '../service/mixing/meters/meterStrip'
import {
  type MeterRight,
  redeemMeterTicket,
} from '../service/mixing/meters/meterTickets'
import {
  clearMeterWatch,
  isWatchingMeters,
  setMeterWatch,
} from '../service/mixing/meters/meterWatches'
import type {
  LevelsFrame,
  MeterSet,
  RtaFrame,
} from '../service/mixing/meters/types'
import { syncInputMeters } from '../service/mixing/mixers/inputs/meters/syncInputMeters'
import {
  closeMonitorSocket,
  openMonitorSocket,
} from '../service/mixing/monitor/stream/monitorSockets'
import type { RecordingLiveFrame } from '../service/mixing/recordings/live/recordingLive'
import {
  closeTerminalSocket,
  openTerminalSocket,
  type TerminalSocketData,
  terminalSocketMessage,
} from '../service/mixing/terminals'
import type { MixingEvent } from '../service/mixing/types'
import type { MusicPlayerState } from '../service/music-player/types'
import {
  getPresentationState,
  setOnSongPresentedCallback,
} from '../service/presentation/presentation-state'
import type {
  PresentationState,
  TextStyleRange,
  VerseLoopTimer,
} from '../service/presentation/types'
import type { LinkShare } from '../service/remote-access/tunnelSession'
import type { ScheduleAutomationState } from '../service/schedule-automation/types'
import type { InBandViewer } from '../service/screen-share/inBandViewer'
import {
  closeScreenShareSocket,
  openScreenShareSocket,
  screenShareSocketMessage,
} from '../service/screen-share/sockets'
import type { MovingBackgroundState } from '../service/slide-templates/theme-backgrounds/types'
import type { SongShowState } from '../service/song-show/types'
import { isStreamTemplate, readStreamView } from '../service/stream-screens'
import {
  getLibraryLoading,
  type LibraryLoading,
} from '../service/sync/libraryLoading'
import {
  closeWebPageSocket,
  openWebPageSocket,
  type WebPageSocket,
  webPageSocketMessage,
} from '../service/web-pages/sockets'
import { wsLogger } from '../utils/fileLogger'

export interface WebSocketData extends SocketCredentials {
  clientId: string
  /** The encrypted link it came over (waitingBytes). */
  link?: LinkShare
  displayId?: number
  /** A screen-share stream socket (routes/screen-share.ts), not a client. */
  screenShare?: 'ingest' | 'viewer'
  /** The sharer's ingest socket sends H.264 (else JPEG only: MJPEG screens). */
  screenShareVideo?: boolean
  /** A share's or web page's viewer behind the encrypted link (inBandViewer.ts). */
  inBand?: InBandViewer
  /** A share's viewer with no encryption: only while it is on the screens. */
  guest?: boolean
  /** A web page's socket (routes/web-pages.ts), not a client. */
  webPage?: WebPageSocket
  /** A socket of Listen (routes/mixing-monitor.ts): the mix it hears, not a client. */
  monitor?: { mixKey: string }
  /** A livestream screen OBS draws with no encryption (streamSockets), not a client. */
  streamScreen?: true
  /** A terminal's viewer socket (/ws/terminal, opened with a ticket), not a client. */
  terminal?: TerminalSocketData
  /** Opened by the app's own windows or someone with `mixing.view`: it may follow the mixer and watch it (`mixing_subscribe`, `mixing_watch`), like /api/mixing. */
  mixingView?: boolean
}

export type PresentationMessage = {
  type: 'presentation_state'
  payload: PresentationState
}

export type ScreenConfigUpdatedMessage = {
  type: 'screen_config_updated'
  payload: {
    screenId: number
    updatedAt: number
  }
}

export type BibleTopicsUpdatedMessage = {
  type: 'bible_topics_updated'
  payload: {
    topicId: number
    updatedAt: number
  }
}

export type SlideTemplateUpdatedMessage = {
  type: 'slide_template_updated'
  payload: {
    templateId: number
    updatedAt: number
  }
}

/** A template's unsaved design while it is edited, drawn live on its screens. */
export type SlideTemplatePreviewMessage = {
  type: 'slide_template_preview'
  payload: {
    templateId: number
    /** Only this screen draws it; without it, every screen on the template. */
    screenId?: number
    design: Record<string, unknown> | null
    updatedAt: number
  }
}

export type SlideHighlightsUpdatedMessage = {
  type: 'slide_highlights_updated'
  payload: {
    highlights: TextStyleRange[]
    updatedAt: number
  }
}

export type SongUpdatedMessage = {
  type: 'song_updated'
  payload: {
    songId: number
    updatedAt: number
  }
}

export type SongsChangedMessage = {
  type: 'songs_changed'
}

export type ChordVersionsUpdatedMessage = {
  type: 'chord_versions_updated'
  payload: {
    songId: number
    updatedAt: number
  }
}

export type SyncAppliedMessage = {
  type: 'sync_applied'
  payload: {
    /** Number of changes just applied from other devices. */
    appliedCount: number
    updatedAt: number
  }
}

/** What the database still fills in behind the pages (libraryLoading.ts). */
export type LibraryProgressMessage = {
  type: 'library_progress'
}

export type LibraryLoadingMessage = {
  type: 'library_loading'
  payload: LibraryLoading
}

export type BackendStatusMessage = {
  type: 'backend_status'
  payload: BackendStatus
}

// Store connected clients with last activity timestamp
interface ClientConnection {
  ws: ServerWebSocket<WebSocketData>
  lastActivity: number
  /** A Mixing page on screen asked for every console parameter move (`mixing_subscribe`). */
  mixing?: boolean
  /** It has the Changes view open (`mixing_watch`): the console's own moves are logged while one does. */
  timeline?: boolean
  /** Showed a meter ticket (issued behind `mixing.view`): it may watch meters. */
  meters?: MeterRight
}
const clients = new Map<string, ClientConnection>()
countTimelinesWith(
  () => [...clients.values()].filter((client) => client.timeline).length,
)

/**
 * Sends a message only to the sockets opened from this machine, for what a
 * LAN client must never see (a login pairing code).
 */
export function sendToLocalClients(message: string) {
  for (const [clientId, conn] of clients) {
    if (!conn.ws.data.local) continue
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Get all connected client IDs
 */
export function getAllClientIds(): string[] {
  return Array.from(clients.keys())
}

// Track if any client is recording a shortcut (disables MIDI shortcut execution)
let shortcutRecordingInProgress = false

/**
 * Check if any client is currently recording a shortcut
 * Used by MIDI shortcut handler to skip execution during recording
 */
export function isShortcutRecordingActive(): boolean {
  return shortcutRecordingInProgress
}

// Stale connection cleanup interval (60 seconds)
const STALE_CHECK_INTERVAL_MS = 60_000
// Consider connection stale after 90 seconds of no activity (3x ping interval of 30s)
const STALE_TIMEOUT_MS = 90_000

/**
 * Clean up stale connections that haven't sent any activity
 */
function cleanupStaleConnections() {
  const now = Date.now()
  let cleanedCount = 0
  let closedScreen = false

  for (const [clientId, client] of clients) {
    const inactiveTime = now - client.lastActivity
    if (inactiveTime > STALE_TIMEOUT_MS) {
      wsLogger.info(
        `Removing stale client ${clientId} (inactive for ${Math.round(inactiveTime / 1000)}s)`,
      )
      try {
        client.ws.close(1000, 'Connection stale')
      } catch {
        // Ignore close errors on already dead connections
      }
      clients.delete(clientId)
      if (forgetScreenSize(clientId)) closedScreen = true
      cleanedCount++
    }
  }
  if (cleanedCount > 0) timelinesChanged()
  if (closedScreen) broadcastScreenSizes()

  if (cleanedCount > 0) {
    wsLogger.info(
      `Cleaned up ${cleanedCount} stale connections (remaining: ${clients.size})`,
    )
  }
}

// Start the stale connection cleanup interval
setInterval(cleanupStaleConnections, STALE_CHECK_INTERVAL_MS)

// Callback to get initial OBS status for new clients
let getOBSStatusCallback:
  | (() => {
      connection: OBSConnectionStatusMessage['payload']
      streaming: OBSStreamingStatusMessage['payload']
      currentScene: string | null
    })
  | null = null

/**
 * Register a callback to provide OBS status for new WebSocket clients
 */
export function setOBSStatusProvider(
  callback: () => {
    connection: OBSConnectionStatusMessage['payload']
    streaming: OBSStreamingStatusMessage['payload']
    currentScene: string | null
  },
) {
  getOBSStatusCallback = callback
}

// The running stream, for new clients (null: none started by Church Hub)
let getLivestreamStatusCallback:
  | (() => LivestreamStatusMessage['payload'] | null)
  | null = null

/**
 * Register a callback that gives a new WebSocket client the stream Church
 * Hub runs, so a page opened mid-stream shows it live, YouTube or not.
 */
export function setLivestreamStatusProvider(
  callback: () => LivestreamStatusMessage['payload'] | null,
) {
  getLivestreamStatusCallback = callback
}

// Callback to get initial music player state for new clients
let getMusicStateCallback:
  | (() => MusicPlayerStateMessage['payload'] | null)
  | null = null

/**
 * Register a callback to provide music player state for new WebSocket clients
 */
export function setMusicStateProvider(
  callback: () => MusicPlayerStateMessage['payload'] | null,
) {
  getMusicStateCallback = callback
}

/**
 * Generates a unique client ID
 */
function generateClientId(): string {
  return `client-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
}

/**
 * Handles new WebSocket connections
 */
export function handleWebSocketOpen(ws: ServerWebSocket<WebSocketData>) {
  if (ws.data.screenShare) return openScreenShareSocket(ws)
  if (ws.data.webPage) return openWebPageSocket(ws, ws.data.webPage)
  if (ws.data.monitor) return openMonitorSocket(ws)
  if (ws.data.terminal) return openTerminalSocket(ws)
  if (ws.data.streamScreen) {
    return openStreamSocket(ws, getOBSStatusCallback?.().currentScene ?? null)
  }
  const clientId = ws.data.clientId || generateClientId()
  ws.data.clientId = clientId
  clients.set(clientId, { ws, lastActivity: Date.now() })

  wsLogger.info(`Client connected: ${clientId} (total: ${clients.size})`)

  // A screen loads the state over HTTP before its socket opens: a change made
  // in between was broadcast before it listened, so hand it the current state.
  sendWhereHeld(
    ws,
    JSON.stringify({
      type: 'presentation_state',
      payload: getPresentationState(),
    } satisfies PresentationMessage),
    SCREEN_VIEWERS,
  )
  sendWhereHeld(ws, screenSizesMessage(), SCREEN_VIEWERS)

  // A database still filling in: the page shows so from its first render.
  const loading = getLibraryLoading()
  if (loading.church || loading.bible) {
    try {
      sendToClient(
        ws,
        JSON.stringify({
          type: 'library_loading',
          payload: loading,
        } satisfies LibraryLoadingMessage),
      )
    } catch (error) {
      wsLogger.error(`Failed to send library_loading to ${clientId}: ${error}`)
    }
  }

  // Send initial OBS status to the new client
  if (getOBSStatusCallback) {
    try {
      const status = getOBSStatusCallback()

      // Send connection status
      sendToClient(
        ws,
        JSON.stringify({
          type: 'obs_connection_status',
          payload: status.connection,
        } satisfies OBSConnectionStatusMessage),
      )

      // Send streaming status
      sendToClient(
        ws,
        JSON.stringify({
          type: 'obs_streaming_status',
          payload: status.streaming,
        } satisfies OBSStreamingStatusMessage),
      )

      // Send current scene if connected
      if (status.currentScene) {
        sendToClient(
          ws,
          JSON.stringify({
            type: 'obs_current_scene',
            payload: {
              sceneName: status.currentScene,
              updatedAt: Date.now(),
            },
          } satisfies OBSCurrentSceneMessage),
        )
      }

      wsLogger.debug(`Sent initial OBS status to ${clientId}`)
    } catch (error) {
      wsLogger.error(
        `Failed to send initial OBS status to ${clientId}: ${error}`,
      )
    }
  }

  const livestreamStatus = getLivestreamStatusCallback?.()
  if (livestreamStatus) {
    sendWhereHeld(
      ws,
      JSON.stringify({
        type: 'livestream_status',
        payload: livestreamStatus,
      } satisfies LivestreamStatusMessage),
      LIVESTREAM_VIEWERS,
    )
  }
  if (youtubeVideoStatus) {
    sendWhereHeld(
      ws,
      youtubeVideoStatusMessage(youtubeVideoStatus),
      LIVESTREAM_VIEWERS,
    )
  }

  // Send initial music player state to the new client
  if (getMusicStateCallback) {
    try {
      const musicState = getMusicStateCallback()

      if (musicState) {
        sendToClient(
          ws,
          JSON.stringify({
            type: 'music_state',
            payload: musicState,
          } satisfies MusicPlayerStateMessage),
        )
        wsLogger.debug(`Sent initial music state to ${clientId}`)
      }
    } catch (error) {
      wsLogger.error(
        `Failed to send initial music state to ${clientId}: ${error}`,
      )
    }
  }
}

/**
 * Handles WebSocket messages from clients
 */
export function handleWebSocketMessage(
  ws: ServerWebSocket<WebSocketData>,
  message: string | Buffer,
) {
  if (ws.data.screenShare) return screenShareSocketMessage(ws, message)
  if (ws.data.webPage) {
    return webPageSocketMessage(ws, ws.data.webPage, message)
  }
  if (ws.data.monitor) return
  // Before any logging: a terminal's messages are what someone types.
  if (ws.data.terminal) return terminalSocketMessage(ws, message)
  if (ws.data.streamScreen) return streamSocketMessage(ws, message)
  try {
    const data = JSON.parse(message.toString())
    const clientId = ws.data.clientId

    // Update last activity time for this client
    const client = clients.get(clientId)
    if (client) {
      client.lastActivity = Date.now()
    }

    // Handle ping/pong for keepalive, and for this computer's clock: a screen
    // elsewhere counts a countdown by it.
    if (data.type === 'ping') {
      sendToClient(ws, JSON.stringify({ type: 'pong', now: Date.now() }))
      return
    }

    // Mixing's own commands, gated by the socket's mixing.view (or this
    // machine's windows) as its upgrade found it.
    // A Mixing page came on screen (or left it): only it gets every console move.
    if (data.type === 'mixing_subscribe') {
      if (client)
        client.mixing = ws.data.mixingView === true && data.payload?.on === true
      return
    }

    // The Changes view came on screen (or left it): the console's own moves are logged while one is.
    // Watching needs mixing.view, as POST /api/mixing/watch does.
    if (data.type === 'mixing_watch') {
      if (client) {
        client.timeline =
          ws.data.mixingView === true && data.payload?.on === true
      }
      timelinesChanged()
      return
    }

    // The meters on screen now (CH-259: only while visible); none stops them.
    if (data.type === 'mixing_meters') {
      if (client) watchMeters(clientId, client, data.payload)
      return
    }

    wsLogger.debug(`Message from ${clientId}: ${JSON.stringify(data)}`)

    if (typeof data.type !== 'string') return
    guardCommand(ws, data.type, () => runCommand(ws, data))
  } catch (error) {
    wsLogger.error(`Failed to parse message: ${error}`)
  }
}

/** A command its socket's account may send (guardCommand checked it). */
function runCommand(
  ws: ServerWebSocket<WebSocketData>,
  data: { type: string; payload?: Record<string, unknown> },
) {
  const clientId = ws.data.clientId
  // Handle shortcut recording state changes (disables MIDI shortcuts during recording)
  if (data.type === 'shortcut_recording_start') {
    shortcutRecordingInProgress = true
    wsLogger.debug(`Shortcut recording started by ${clientId}`)
    return
  }

  if (data.type === 'shortcut_recording_stop') {
    shortcutRecordingInProgress = false
    wsLogger.debug(`Shortcut recording stopped by ${clientId}`)
    return
  }

  // A screen's window says how large it draws, for the previews to match it
  if (data.type === 'screen_size') {
    // Gone while its permission was looked up: nothing would forget it
    if (!clients.has(clientId)) return
    const local = ws.data.local === true
    if (reportScreenSize(clientId, data.payload, local)) broadcastScreenSizes()
    return
  }

  // A template being edited: its screens elsewhere draw the unsaved design
  // (null: back to the saved one)
  if (data.type === 'slide_template_preview') {
    const { templateId, screenId, design } =
      data.payload as SlideTemplatePreviewMessage['payload']
    const preview: SlideTemplatePreviewMessage = {
      type: 'slide_template_preview',
      payload: { templateId, screenId, design, updatedAt: Date.now() },
    }
    const previewMessage = JSON.stringify(preview)
    sendToStreamScreens(() => (isStreamTemplate(templateId) ? preview : null))

    wsLogger.debug(
      `Broadcasting slide template preview for template ${templateId}`,
    )

    // Broadcast to all clients except the sender
    for (const [id, conn] of clients) {
      if (id !== ws.data.clientId) {
        try {
          sendToClient(conn.ws, previewMessage)
        } catch (error) {
          wsLogger.error(`Failed to send preview to ${id}: ${error}`)
          clients.delete(id)
        }
      }
    }
  }

  // Handle MIDI-related messages from clients
  if (data.type?.startsWith('midi_') && midiMessageHandler) {
    midiMessageHandler(data.type, data.payload || {})
  }

  // Handle Music Player messages from clients
  if (data.type?.startsWith('music_')) {
    if (musicCommandHandler) {
      Promise.resolve(musicCommandHandler(data.type, data.payload || {})).catch(
        (err) => {
          wsLogger.error(`Music command '${data.type}' failed: ${err}`)
        },
      )
    } else {
      wsLogger.warn(
        `Music command '${data.type}' received but handler not yet registered (server still initializing)`,
      )
    }
  }
}

/**
 * Handles WebSocket disconnections
 */
export function handleWebSocketClose(ws: ServerWebSocket<WebSocketData>) {
  if (ws.data.screenShare) return closeScreenShareSocket(ws)
  if (ws.data.webPage) return closeWebPageSocket(ws, ws.data.webPage)
  if (ws.data.monitor) return closeMonitorSocket(ws)
  if (ws.data.terminal) return closeTerminalSocket(ws)
  if (ws.data.streamScreen) return closeStreamSocket(ws)
  if (ws.data.clientId) {
    const clientId = ws.data.clientId
    clients.delete(clientId)
    if (forgetScreenSize(clientId)) broadcastScreenSizes()
    timelinesChanged()
    clearMeterWatch(clientId)
    void syncConsoleMeters()
    void syncHostFxMeters()
    void syncBroadcastMeters()
    void syncInputMeters()
    wsLogger.info(`Client disconnected: ${clientId} (total: ${clients.size})`)
  }
}

/**
 * Broadcasts presentation state to all connected clients
 */
type PresentationStateListener = (state: PresentationState) => void
const presentationStateListeners = new Set<PresentationStateListener>()

/**
 * Calls `listener` with every presentation state sent to the clients (each
 * change of what the screens show). Returns the function that stops it.
 */
export function onPresentationStateBroadcast(
  listener: PresentationStateListener,
): () => void {
  presentationStateListeners.add(listener)
  return () => presentationStateListeners.delete(listener)
}

type DisplayChangeListener = () => void
const displayChangeListeners = new Set<DisplayChangeListener>()

/**
 * Calls `listener` after each change to what a screen draws besides the
 * presentation state (onPresentationStateBroadcast): a screen's settings, a
 * template, the highlights, the OBS scene, a song. Shared screens send it on.
 * Returns the function that stops it.
 */
export function onDisplayChange(listener: DisplayChangeListener): () => void {
  displayChangeListeners.add(listener)
  return () => displayChangeListeners.delete(listener)
}

function notifyDisplayChange() {
  for (const listener of displayChangeListeners) {
    try {
      listener()
    } catch (error) {
      wsLogger.error(`Display change listener failed: ${error}`)
    }
  }
}

export function broadcastPresentationState(
  state: PresentationMessage['payload'],
) {
  for (const listener of presentationStateListeners) {
    // A failing listener must not keep the state from the screens.
    try {
      listener(state)
    } catch (error) {
      wsLogger.error(`Presentation state listener failed: ${error}`)
    }
  }

  const message = JSON.stringify({
    type: 'presentation_state',
    payload: state,
  } satisfies PresentationMessage)

  wsLogger.debug(`Broadcasting presentation_state to ${clients.size} clients`)

  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, SCREEN_VIEWERS)
  }
  sendStreamView(state)
}

/**
 * Broadcasts screen config update to all connected clients
 */
export function broadcastScreenConfigUpdated(screenId: number) {
  notifyDisplayChange()
  const update: ScreenConfigUpdatedMessage = {
    type: 'screen_config_updated',
    payload: { screenId, updatedAt: Date.now() },
  }
  const message = JSON.stringify(update)
  sendToStreamScreens(() => update)

  wsLogger.debug(
    `Broadcasting screen config update for screen ${screenId} to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Notifies all connected clients that Drive sync just applied changes from
 * other devices, so open views can refetch songs/schedules and show badges.
 */
/** A Bible topic's templates changed: clients reload the topics. */
export function broadcastBibleTopicsUpdated(topicId: number) {
  const message = JSON.stringify({
    type: 'bible_topics_updated',
    payload: { topicId, updatedAt: Date.now() },
  } satisfies BibleTopicsUpdatedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** A slide template was saved, created or deleted: clients refetch it. */
export function broadcastSlideTemplateUpdated(templateId: number) {
  notifyDisplayChange()
  const update: SlideTemplateUpdatedMessage = {
    type: 'slide_template_updated',
    payload: { templateId, updatedAt: Date.now() },
  }
  const message = JSON.stringify(update)
  sendToStreamScreens(() => update)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

export type MovingBackgroundMessage = {
  type: 'moving_background'
  payload: MovingBackgroundState
}

/** A moving background's download started, went on or ended: the pages offering it say so. */
export function broadcastMovingBackground(state: MovingBackgroundState) {
  const message = JSON.stringify({
    type: 'moving_background',
    payload: state,
  } satisfies MovingBackgroundMessage)
  for (const { ws } of clients.values()) {
    sendWhereHeld(ws, message, ['displays.view'])
  }
}

export function broadcastSyncApplied(appliedCount: number) {
  const message = JSON.stringify({
    type: 'sync_applied',
    payload: {
      appliedCount,
      updatedAt: Date.now(),
    },
  } satisfies SyncAppliedMessage)

  wsLogger.debug(`Broadcasting sync_applied to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Church Hub Cloud's sign-in or connection changed. Nothing else: a page
 * that shows it reads it again, from routes that check who asks.
 */
export type CloudAccountChangedMessage = {
  type: 'cloud_account_changed'
  payload: { updatedAt: number }
}

/** Tells every page the cloud account changed; see CloudAccountChangedMessage. */
export function broadcastCloudAccountChanged() {
  const message = JSON.stringify({
    type: 'cloud_account_changed',
    payload: { updatedAt: Date.now() },
  } satisfies CloudAccountChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * The proposals to the control room changed (one sent, answered or taken
 * back). Nothing else: a page that may see them reads them again from
 * GET /api/proposals, which checks who asks.
 */
export type ProposalsChangedMessage = {
  type: 'proposals_changed'
  payload: { updatedAt: number }
}

/** Tells every page the proposals changed; see ProposalsChangedMessage. */
export function broadcastProposalsChanged() {
  const message = JSON.stringify({
    type: 'proposals_changed',
    payload: { updatedAt: Date.now() },
  } satisfies ProposalsChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * More of the church's library went in during its first sync: the pages
 * read again only the songs lists still at their first page.
 */
export function broadcastLibraryProgress() {
  const message = JSON.stringify({
    type: 'library_progress',
  } satisfies LibraryProgressMessage)
  wsLogger.debug(`Broadcasting library_progress to ${clients.size} clients`)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** What the database still fills in changed (libraryLoading.ts). */
export function broadcastLibraryLoading(loading: LibraryLoading) {
  const message = JSON.stringify({
    type: 'library_loading',
    payload: loading,
  } satisfies LibraryLoadingMessage)
  wsLogger.debug(`Broadcasting library_loading to ${clients.size} clients`)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** The sync service or the relay went down or came back (backend-status). */
export function broadcastBackendStatus(status: BackendStatus) {
  const message = JSON.stringify({
    type: 'backend_status',
    payload: status,
  } satisfies BackendStatusMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * The changes proposed to programs changed (proposed, approved, rejected,
 * withdrawn): pages read them again (GET /api/program-proposals). No data:
 * each page reads only what it may see.
 */
export type ProgramProposalsChangedMessage = {
  type: 'program_proposals_changed'
  payload: { updatedAt: number }
}

/** Tells every page the program proposals changed. */
export function broadcastProgramProposalsChanged() {
  sendToAll(
    JSON.stringify({
      type: 'program_proposals_changed',
      payload: { updatedAt: Date.now() },
    } satisfies ProgramProposalsChangedMessage),
  )
}

/** A program's items changed (an approved proposal): pages showing it read it again. */
export type ScheduleChangedMessage = {
  type: 'schedule_changed'
  payload: { scheduleId: number }
}

/** Tells every page a program changed; see ScheduleChangedMessage. */
export function broadcastScheduleChanged(scheduleId: number) {
  sendToAll(
    JSON.stringify({
      type: 'schedule_changed',
      payload: { scheduleId },
    } satisfies ScheduleChangedMessage),
  )
}

function sendToAll(message: string) {
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * A presentation picked its random items again (verses, a video): pages
 * showing it read it again.
 */
export function broadcastSchedulePicks(scheduleId: number) {
  const message = JSON.stringify({
    type: 'schedule_picks',
    payload: { scheduleId },
  })
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts what the presentation runner is doing (running which
 * presentation, at which step, when the next one goes up, or stopped).
 */
/**
 * A web page was opened, closed or changed. Only the fact is sent: its address
 * is for who may present, who then reads GET /api/web-pages.
 */
export function broadcastWebPagesChanged() {
  const message = JSON.stringify({ type: 'web_pages_changed' })
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

export function broadcastScheduleAutomation(state: ScheduleAutomationState) {
  const message = JSON.stringify({
    type: 'schedule_automation',
    payload: state,
  })

  wsLogger.debug(`Broadcasting schedule_automation to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts whether the player's song is on the screens, and at which slide
 * (service/song-show).
 */
export function broadcastSongShow(state: SongShowState) {
  const message = JSON.stringify({ type: 'song_show', payload: state })

  wsLogger.debug(`Broadcasting song_show to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts the verse slideshow's timer each time it starts, changes speed
 * or stops (null).
 */
export function broadcastVerseLoopTimer(timer: VerseLoopTimer | null) {
  const message = JSON.stringify({ type: 'verse_loop_timer', payload: timer })

  wsLogger.debug(`Broadcasting verse_loop_timer to ${clients.size} clients`)

  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, SCREEN_VIEWERS)
  }
}

const screenSizesMessage = () =>
  JSON.stringify({ type: 'screen_sizes', payload: screenSizes() })

/** Tells the previews how large the open screens draw (screenSizes). */
function broadcastScreenSizes() {
  const message = screenSizesMessage()
  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, SCREEN_VIEWERS)
  }
}

/**
 * Gets the number of connected clients
 */
export function getConnectedClients(): number {
  return clients.size
}

/**
 * Broadcasts slide highlights to all connected clients
 */
export function broadcastSlideHighlights(highlights: TextStyleRange[]) {
  notifyDisplayChange()
  const message = JSON.stringify({
    type: 'slide_highlights_updated',
    payload: {
      highlights,
      updatedAt: Date.now(),
    },
  } satisfies SlideHighlightsUpdatedMessage)

  wsLogger.debug(
    `Broadcasting slide highlights (${highlights.length}) to ${clients.size} clients`,
  )

  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, SCREEN_VIEWERS)
  }
  sendToStreamScreens(() => ({
    type: 'slide_highlights_updated',
    payload: {
      highlights: readStreamView().slideHighlights,
      updatedAt: Date.now(),
    },
  }))
}

// OBS/Livestream message types
export type OBSConnectionStatusMessage = {
  type: 'obs_connection_status'
  payload: {
    connected: boolean
    host: string
    port: number
    error?: string
    updatedAt: number
  }
}

export type OBSStreamingStatusMessage = {
  type: 'obs_streaming_status'
  payload: {
    isStreaming: boolean
    isRecording: boolean
    updatedAt: number
  }
}

export type OBSCurrentSceneMessage = {
  type: 'obs_current_scene'
  payload: {
    sceneName: string
    updatedAt: number
  }
}

export type LivestreamStatusMessage = {
  type: 'livestream_status'
  payload: {
    isLive: boolean
    broadcastId: string | null
    broadcastUrl: string | null
    title: string | null
    startedAt: number | null
    updatedAt: number
  }
}

export type YouTubeAuthStatusMessage = {
  type: 'youtube_auth_status'
  payload: {
    isAuthenticated: boolean
    channelId?: string
    channelName?: string
    expiresAt?: number
    requiresReauth?: boolean
    error?: string
    updatedAt: number
  }
}

export type StreamStartStep =
  | 'creating_broadcast'
  | 'waiting_for_ready'
  | 'delay_before_stream'
  | 'starting_engine'
  | 'starting_obs'
  | 'completed'
  | 'cancelled'
  | 'error'

export type StreamStartProgressMessage = {
  type: 'stream_start_progress'
  payload: {
    step: StreamStartStep
    progress: number
    /** While waiting for YouTube: the seconds before the video starts. */
    secondsLeft?: number
    broadcastId?: string
    error?: string
    /** A refused start: what the pages explain and offer to fix. */
    errorCode?: 'obs-not-on-church-hub' | 'obs-still-on-church-hub'
    /** A start that failed: what is wrong, as the pages explain it. */
    problem?: CaptureProblem
    updatedAt: number
  }
}

/**
 * Broadcasts OBS connection status to all connected clients
 */
export function broadcastOBSConnectionStatus(
  status: OBSConnectionStatusMessage['payload'],
) {
  const message = JSON.stringify({
    type: 'obs_connection_status',
    payload: status,
  } satisfies OBSConnectionStatusMessage)

  wsLogger.debug(
    `Broadcasting OBS connection status to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts OBS streaming status to all connected clients
 */
export function broadcastOBSStreamingStatus(
  status: OBSStreamingStatusMessage['payload'],
) {
  const message = JSON.stringify({
    type: 'obs_streaming_status',
    payload: status,
  } satisfies OBSStreamingStatusMessage)

  wsLogger.debug(`Broadcasting OBS streaming status to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

type OBSSceneListener = (sceneName: string) => void
const obsSceneListeners = new Set<OBSSceneListener>()

/**
 * Calls `listener` with every OBS scene sent to the clients (the same scene
 * may come twice: when Church Hub switches it and when OBS confirms).
 * Returns the function that stops it.
 */
export function onOBSSceneBroadcast(listener: OBSSceneListener): () => void {
  obsSceneListeners.add(listener)
  return () => obsSceneListeners.delete(listener)
}

/**
 * Broadcasts current OBS scene to all connected clients
 */
export function broadcastOBSCurrentScene(sceneName: string) {
  notifyDisplayChange()
  for (const listener of obsSceneListeners) {
    try {
      listener(sceneName)
    } catch (error) {
      wsLogger.error(`OBS scene listener failed: ${error}`)
    }
  }
  const update: OBSCurrentSceneMessage = {
    type: 'obs_current_scene',
    payload: { sceneName, updatedAt: Date.now() },
  }
  const message = JSON.stringify(update)
  sendToStreamScreens(() => update)
  // A stream screen knows only the scene on now, and the look it has in it.
  sendSceneOfStream()

  wsLogger.debug(`Broadcasting OBS current scene to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * The OBS scenes changed: one was added, edited, removed or reordered here,
 * or OBS's own scene list changed. Pages read them again instead of polling.
 */
export type OBSScenesChangedMessage = {
  type: 'obs_scenes_changed'
  payload: { updatedAt: number }
}

/** Tells every page the OBS scenes changed; see OBSScenesChangedMessage. */
export function broadcastOBSScenesChanged() {
  const message = JSON.stringify({
    type: 'obs_scenes_changed',
    payload: { updatedAt: Date.now() },
  } satisfies OBSScenesChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** The notifications history changed: pages read it again, never poll it. */
export type NotificationsChangedMessage = {
  type: 'notifications_changed'
  payload: { updatedAt: number }
}

/** Tells every page the notifications changed; see NotificationsChangedMessage. */
export function broadcastNotificationsChanged() {
  const message = JSON.stringify({
    type: 'notifications_changed',
    payload: { updatedAt: Date.now() },
  } satisfies NotificationsChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** A backup or a restore started, went on or ended; the pages show it and never poll. */
export type BackupJobMessage = { type: 'backup_job'; payload: BackupJob }

/** Tells the pages of who may back up where the backup is; see BackupJobMessage. */
export function broadcastBackupJob(job: BackupJob) {
  const message = JSON.stringify({
    type: 'backup_job',
    payload: job,
  } satisfies BackupJobMessage)
  for (const { ws } of clients.values()) {
    sendWhereHeld(ws, message, ['settings.edit'])
  }
}

/** Tells who may follow the livestream (LIVESTREAM_VIEWERS) how it does. */
export function broadcastLivestreamStatus(
  status: LivestreamStatusMessage['payload'],
) {
  const message = JSON.stringify({
    type: 'livestream_status',
    payload: status,
  } satisfies LivestreamStatusMessage)

  wsLogger.debug(`Broadcasting livestream status to ${clients.size} clients`)

  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, LIVESTREAM_VIEWERS)
  }
}

/**
 * Broadcasts YouTube auth status to all connected clients
 */
export function broadcastYouTubeAuthStatus(
  status: YouTubeAuthStatusMessage['payload'],
) {
  const message = JSON.stringify({
    type: 'youtube_auth_status',
    payload: status,
  } satisfies YouTubeAuthStatusMessage)

  wsLogger.info(
    `Broadcasting YouTube auth status to ${clients.size} clients: isAuthenticated=${status.isAuthenticated}`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** Tells who may follow the livestream (LIVESTREAM_VIEWERS) how its start goes. */
export function broadcastStreamStartProgress(
  status: StreamStartProgressMessage['payload'],
) {
  const message = JSON.stringify({
    type: 'stream_start_progress',
    payload: status,
  } satisfies StreamStartProgressMessage)

  wsLogger.debug(
    `Broadcasting stream start progress (${status.step}) to ${clients.size} clients`,
  )

  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, LIVESTREAM_VIEWERS)
  }
}

export type HlsStatusMessage = {
  type: 'hls_status'
  payload: HlsUploadStatus
}

/**
 * Broadcasts the livestream's HLS upload (segments up, how far behind, the
 * last error) to all connected clients
 */
export function broadcastHlsStatus(status: HlsUploadStatus) {
  const message = JSON.stringify({
    type: 'hls_status',
    payload: status,
  } satisfies HlsStatusMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

export type YouTubeVideoStatusMessage = {
  type: 'youtube_video_status'
  payload: YouTubeVideoStatus
}

/** The last status sent, for a page opened mid-stream. */
let youtubeVideoStatus: YouTubeVideoStatus | null = null

function youtubeVideoStatusMessage(payload: YouTubeVideoStatus) {
  return JSON.stringify({
    type: 'youtube_video_status',
    payload,
  } satisfies YouTubeVideoStatusMessage)
}

/** Tells who may follow the livestream (LIVESTREAM_VIEWERS) how its video does on YouTube. */
export function broadcastYouTubeVideoStatus(status: YouTubeVideoStatus) {
  youtubeVideoStatus = status
  const message = youtubeVideoStatusMessage(status)
  for (const conn of clients.values()) {
    sendWhereHeld(conn.ws, message, LIVESTREAM_VIEWERS)
  }
}

// Settings message types
export type SettingsUpdatedMessage = {
  type: 'settings_updated'
  payload: {
    table: string
    key: string
    updatedAt: number
  }
}

/**
 * Broadcasts settings update to all connected clients
 */
export function broadcastSettingsUpdated(table: string, key: string) {
  const message = JSON.stringify({
    type: 'settings_updated',
    payload: {
      table,
      key,
      updatedAt: Date.now(),
    },
  } satisfies SettingsUpdatedMessage)

  wsLogger.debug(
    `Broadcasting settings update (${table}/${key}) to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** Many songs changed at once (tellPagesSongsChanged): the pages read theirs again. */
export function broadcastSongsChanged() {
  notifyDisplayChange()
  const message = JSON.stringify({
    type: 'songs_changed',
  } satisfies SongsChangedMessage)
  wsLogger.debug(`Broadcasting songs_changed to ${clients.size} clients`)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts song update to all connected clients
 */
export function broadcastSongUpdated(songId: number) {
  notifyDisplayChange()
  const message = JSON.stringify({
    type: 'song_updated',
    payload: {
      songId,
      updatedAt: Date.now(),
    },
  } satisfies SongUpdatedMessage)

  wsLogger.debug(
    `Broadcasting song update (id=${songId}) to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Tells every client a song's chord versions, or someone's pick of one,
 * changed: each refetches its own view of them.
 */
export function broadcastChordVersionsUpdated(songId: number) {
  const message = JSON.stringify({
    type: 'chord_versions_updated',
    payload: { songId, updatedAt: Date.now() },
  } satisfies ChordVersionsUpdatedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

// Sidebar navigation message type
export type SidebarNavigationMessage = {
  type: 'sidebar_navigation'
  payload: {
    route: string
    focusSearch: boolean
  }
}

/**
 * Broadcasts sidebar navigation command to all connected clients
 * Used for MIDI shortcuts that navigate to sidebar pages
 */
export function broadcastSidebarNavigation(
  route: string,
  focusSearch: boolean,
) {
  const message = JSON.stringify({
    type: 'sidebar_navigation',
    payload: {
      route,
      focusSearch,
    },
  } satisfies SidebarNavigationMessage)

  wsLogger.debug(
    `Broadcasting sidebar navigation (${route}) to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

// MIDI message types
export type MIDIMessageEvent = {
  type: 'midi_message'
  payload: {
    type: 'note_on' | 'note_off' | 'control_change'
    channel: number
    note?: number
    controller?: number
    value: number
    timestamp: number
  }
}

export type MIDIDevicesEvent = {
  type: 'midi_devices'
  payload: {
    inputs: Array<{ id: number; name: string; type: 'input' }>
    outputs: Array<{ id: number; name: string; type: 'output' }>
  }
}

export type MIDIConnectionStatusEvent = {
  type: 'midi_connection_status'
  payload: {
    enabled: boolean
    inputConnected: boolean
    outputConnected: boolean
    inputDevice: string | null
    outputDevice: string | null
    inputDeviceName: string | null
    outputDeviceName: string | null
    isReconnecting: boolean
    reconnectingInputDevice: string | null
    reconnectingOutputDevice: string | null
  }
}

/**
 * Broadcasts MIDI message to all connected clients
 */
export function broadcastMIDIMessage(message: MIDIMessageEvent['payload']) {
  const wsMessage = JSON.stringify({
    type: 'midi_message',
    payload: message,
  } satisfies MIDIMessageEvent)

  wsLogger.info(`Broadcasting MIDI message to ${clients.size} clients`, message)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, wsMessage)
      wsLogger.debug(`Sent MIDI message to client ${clientId}`)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts MIDI devices list to all connected clients
 */
export function broadcastMIDIDevices(devices: MIDIDevicesEvent['payload']) {
  const message = JSON.stringify({
    type: 'midi_devices',
    payload: devices,
  } satisfies MIDIDevicesEvent)

  wsLogger.debug(`Broadcasting MIDI devices to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts MIDI connection status to all connected clients
 */
export function broadcastMIDIConnectionStatus(
  status: MIDIConnectionStatusEvent['payload'],
) {
  const message = JSON.stringify({
    type: 'midi_connection_status',
    payload: status,
  } satisfies MIDIConnectionStatusEvent)

  wsLogger.debug(
    `Broadcasting MIDI connection status to ${clients.size} clients`,
  )

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

// Callback for handling MIDI-related WebSocket messages
let midiMessageHandler:
  | ((type: string, payload: Record<string, unknown>) => void)
  | null = null

/**
 * Register a handler for MIDI WebSocket messages from clients
 */
export function setMIDIMessageHandler(
  handler: (type: string, payload: Record<string, unknown>) => void,
) {
  midiMessageHandler = handler
}

// Music Player message types
export type MusicPlayerStateMessage = {
  type: 'music_state'
  payload: MusicPlayerState
}

// Callback for handling Music Player WebSocket messages
let musicCommandHandler:
  | ((type: string, payload: Record<string, unknown>) => void)
  | null = null

/**
 * Register a handler for Music Player WebSocket messages from clients
 */
export function setMusicCommandHandler(
  handler: (type: string, payload: Record<string, unknown>) => void,
) {
  musicCommandHandler = handler
}

/**
 * Broadcasts music player state to all connected clients
 */
export function broadcastMusicState(state: MusicPlayerStateMessage['payload']) {
  const message = JSON.stringify({
    type: 'music_state',
    payload: state,
  } satisfies MusicPlayerStateMessage)

  wsLogger.debug(`Broadcasting music state to ${clients.size} clients`)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

export type MusicVolumeMessage = {
  type: 'music_volume'
  payload: { volume: number }
}

/**
 * The music's volume as it moves, on its own: a drag of the slider sends many
 * and the whole state carries the queue.
 */
export function broadcastMusicVolume(volume: number) {
  const message = JSON.stringify({
    type: 'music_volume',
    payload: { volume },
  } satisfies MusicVolumeMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

// ============================================================================
// LIVE TRANSLATION MESSAGE TYPES
// ============================================================================

import type {
  LiveTranslationState,
  TranscriptionEntry,
} from '../service/live-translation/types'

export type TranslationStateMessage = {
  type: 'translation_state'
  payload: LiveTranslationState
}

export type TranslationAudioLevelMessage = {
  type: 'translation_audio_level'
  payload: {
    level: number
    type: 'input' | 'output'
    targetId?: string
    timestamp: number
  }
}

export type TranslationTranscriptionMessage = {
  type: 'translation_transcription'
  payload: TranscriptionEntry
  action: 'add' | 'update'
}

export type TranslationAudioOutputMessage = {
  type: 'translation_audio_output'
  payload: {
    targetId: string
    data: string // base64 PCM 24kHz
    timestamp: number
  }
}

/**
 * Broadcasts live translation state to all connected clients
 */
export function broadcastTranslationState(state: LiveTranslationState) {
  const message = JSON.stringify({
    type: 'translation_state',
    payload: state,
  } satisfies TranslationStateMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts audio level updates for input/output
 */
export function broadcastTranslationAudioLevel(
  level: number,
  type: 'input' | 'output',
  targetId?: string,
) {
  const message = JSON.stringify({
    type: 'translation_audio_level',
    payload: { level, type, targetId, timestamp: Date.now() },
  } satisfies TranslationAudioLevelMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendFrame(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts transcription entries (source or translated text)
 */
export function broadcastTranslationTranscription(
  entry: TranscriptionEntry,
  action: 'add' | 'update',
) {
  const message = JSON.stringify({
    type: 'translation_transcription',
    payload: entry,
    action,
  } satisfies TranslationTranscriptionMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * Broadcasts translated audio output (PCM 24kHz) as base64
 */
export function broadcastTranslationAudioOutput(
  targetId: string,
  pcmData: Buffer,
) {
  const message = JSON.stringify({
    type: 'translation_audio_output',
    payload: {
      targetId,
      data: pcmData.toString('base64'),
      timestamp: Date.now(),
    },
  } satisfies TranslationAudioOutputMessage)

  for (const [clientId, conn] of clients) {
    try {
      sendFrame(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

// Register callback to broadcast song updates when songs are presented
// This avoids circular dependencies between websocket and presentation-state modules
setOnSongPresentedCallback(broadcastSongUpdated)

/**
 * The chat changed (service/chat): a message, a room made, renamed, cleared
 * or deleted. The rooms and messages stay behind /api/chat (chat.use): a
 * page that may read them asks there again. Guests ask on their own.
 */
export type ChatChangedMessage = {
  type: 'chat_changed'
  payload: { updatedAt: number }
}

/** Tells every page the chat changed; see ChatChangedMessage. */
export function broadcastChatChanged() {
  const message = JSON.stringify({
    type: 'chat_changed',
    payload: { updatedAt: Date.now() },
  } satisfies ChatChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * The church's chat key has a new generation (service/chat-keys): a device or
 * a user was removed. No key is in it: a paired page asks /api/chat/keys
 * (chat.use) again, and a removed device is refused there.
 */
export type ChatKeysChangedMessage = {
  type: 'chat_keys_changed'
  payload: { updatedAt: number }
}

/** Tells every page the chat key changed; see ChatKeysChangedMessage. */
export function broadcastChatKeysChanged() {
  const message = JSON.stringify({
    type: 'chat_keys_changed',
    payload: { updatedAt: Date.now() },
  } satisfies ChatKeysChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/** An automation was made, changed, switched or paused, or one did something: the Automations page reads them again. */
export type AutomationsChangedMessage = {
  type: 'automations_changed'
  payload: { updatedAt: number }
}

export function broadcastAutomationsChanged() {
  const message = JSON.stringify({
    type: 'automations_changed',
    payload: { updatedAt: Date.now() },
  } satisfies AutomationsChangedMessage)
  for (const [clientId, conn] of clients) {
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

/**
 * The mixer changed: its connection (`status`), a strip (`strips`), other
 * parameters of some targets (`params`, with their keys: `channel:3`, `fx:1`),
 * the saved consoles (`consoles`), agents' data (`playbooks`, `memory`,
 * `notes`, `analysis`, `map`, `proposals`, `obs_sync`, `agent_pane`, and `pages` with the pages' ids),
 * the Host FX slots (`hostfx`) or the rooms (`rooms`). The console's data stays
 * behind /api/mixing (mixing.view): a page that may see mixing reads it again
 * from there, only what it shows.
 */
export type MixingChangedMessage = {
  type: 'mixing_changed'
  payload: { what: MixingEvent['type']; targets?: string[]; updatedAt: number }
}

/** What only the Mixer page on screen hear: knob turns, snapshots and backups, locators, recordings. */
const MIXING_ONLY = new Set<MixingEvent['type']>([
  'params',
  'scenes',
  'locators',
  'pages',
  'hostfx',
  'broadcast',
  'signal',
  'recordings',
  'waveform',
  'rooms',
  'obs_sync',
  'ringout',
  'mixers',
  'agent_pane',
  'proposals',
])

/**
 * Tells the pages the mixer changed (service/mixing); see
 * MixingChangedMessage. A console knob turn (`params`), a snapshot or a
 * locator, a recording, an agent page, a phone line check's progress, the
 * OBS camera sync, a room and a mixer configuration go only to the Mixer page on screen, never to projector
 * screens (CH-259).
 */
export function broadcastMixingChanged(event: MixingEvent) {
  const onlyMixing = MIXING_ONLY.has(event.type)
  const message = JSON.stringify({
    type: 'mixing_changed',
    payload: {
      what: event.type,
      ...('targets' in event && {
        targets: event.targets,
      }),
      updatedAt: Date.now(),
    },
  } satisfies MixingChangedMessage)
  for (const [clientId, conn] of clients) {
    if (onlyMixing && !conn.mixing) continue
    try {
      sendToClient(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

export interface MixingRecordingLiveMessage {
  type: 'mixing_recording_live'
  payload: RecordingLiveFrame
}

/**
 * A recording's input levels and time, or a playback's position, about ten
 * times a second: only to the Mixer page on screen (`mixing_subscribe`).
 */
export function broadcastRecordingLive(frame: RecordingLiveFrame) {
  const message = JSON.stringify({
    type: 'mixing_recording_live',
    payload: frame,
  } satisfies MixingRecordingLiveMessage)
  for (const [clientId, conn] of clients) {
    if (!conn.mixing) continue
    try {
      sendFrame(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}

const METER_SETS: MeterSet[] = [
  'levels',
  'rta',
  'hostfx',
  'broadcast',
  'inputs',
  'console',
]

/**
 * A page's meters on screen: `{ sets, rtaSource?, ticket? }`. The first
 * watch shows a ticket from `POST /api/mixing/meters/ticket` (the socket has
 * no user of its own); `sets: []` stops watching.
 */
function watchMeters(
  clientId: string,
  client: ClientConnection,
  payload: unknown,
): void {
  const { sets, rtaSource, ticket } = (payload ?? {}) as {
    sets?: unknown
    rtaSource?: unknown
    ticket?: unknown
  }
  client.meters ??= redeemMeterTicket(ticket) ?? undefined
  const wanted = Array.isArray(sets)
    ? METER_SETS.filter((set) => sets.includes(set))
    : []
  if (!client.meters && wanted.length > 0) {
    wsLogger.debug(`Meters refused to ${clientId}: no ticket`)
    return
  }
  const source = isMeterStrip(rtaSource) ? rtaSource : null
  // A viewer never opens this computer's microphones.
  const allowed = client.meters?.hearsInputs
    ? wanted
    : wanted.filter((set) => set !== 'inputs')
  setMeterWatch(clientId, allowed, source)
  void syncConsoleMeters()
  void syncHostFxMeters()
  void syncBroadcastMeters()
  void syncInputMeters()
}

export type MixingMetersMessage =
  | { type: 'mixing_meters'; payload: LevelsFrame }
  | { type: 'mixing_rta'; payload: RtaFrame }

/** A meter frame to the sockets watching that set, and no other (CH-259); Host FX's are levels frames too. */
export function broadcastMixingMeters(
  event:
    | { set: Exclude<MeterSet, 'rta'>; frame: LevelsFrame }
    | { set: 'rta'; frame: RtaFrame },
) {
  // The console's other meters are a levels frame of their own labels: the page's meter store takes both.
  const message = JSON.stringify(
    (event.set !== 'rta'
      ? { type: 'mixing_meters', payload: event.frame }
      : {
          type: 'mixing_rta',
          payload: event.frame,
        }) satisfies MixingMetersMessage,
  )
  for (const [clientId, conn] of clients) {
    if (!conn.meters || !isWatchingMeters(clientId, event.set)) continue
    try {
      sendFrame(conn.ws, message)
    } catch (error) {
      wsLogger.error(`Failed to send to ${clientId}: ${error}`)
      clients.delete(clientId)
    }
  }
}
