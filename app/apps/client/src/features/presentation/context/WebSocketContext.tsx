import { useQueryClient } from '@tanstack/react-query'
import TauriWebSocket from '@tauri-apps/plugin-websocket'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { isMobile } from '~/config'
import { backendStatusQueryKey } from '~/features/backend-status/hooks/useBackendStatus'
import type { BackendStatus } from '~/features/backend-status/service/backendStatus'
import { BIBLE_TOPICS_QUERY_KEY } from '~/features/bible/topics/hooks/useBibleTopics'
import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { CHAT_KEYS_QUERY_KEY } from '~/features/chat-keys/constants'
import {
  applyLivestreamMessage,
  isLivestreamMessage,
} from '~/features/livestream/socket/applyLivestreamMessage'
import type { LivestreamMessage } from '~/features/livestream/socket/types'
import { isTunnelOpen } from '~/features/remote-access/tunnel/tunnelState'
import { slideTemplatesQueryKey } from '~/features/slide-templates/hooks/useSlideTemplates'
import {
  applyTemplatePreview,
  type TemplateDesign,
} from '~/features/slide-templates/utils/applyTemplatePreview'
import type { ChordMapping, SlideStyleOverride } from '~/features/songs/types'
import type { LibraryLoading } from '~/features/sync/hooks/useLibraryLoading'
import { refreshConsent } from '~/posthog'
import { withoutToken } from '~/service/api-url'
import { buildWsUrl } from '~/service/api-url/buildWsUrl'
import { createLogger } from '~/utils/logger'
import { USAGE_DATA_SETTING } from '../../../../../server/src/service/analytics/usageDataSetting'
import { updateStateIfNewer } from '../hooks/usePresentationControls'
import { presentationStateQueryKey } from '../hooks/usePresentationState'
import { screensQueryKey } from '../hooks/useScreens'
import { slideHighlightsQueryKey } from '../hooks/useSlideHighlights'
import type { PresentationState } from '../types'
import { applyLibraryLoading } from '../utils/applyLibraryLoading'
import { applyLibraryProgress } from '../utils/applyLibraryProgress'
import { refreshLibraryAfterGap } from '../utils/refreshLibraryAfterGap'
import { reloadMissedBeforeListening } from '../utils/reloadMissedBeforeListening'
import { reloadQueries } from '../utils/reloadQueries'

const logger = createLogger('WebSocket')

type WebSocketStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

export interface WebSocketDebugInfo {
  status: WebSocketStatus
  url: string | null
  messageCount: number
  presentationStateCount: number
  lastMessageAt: number | null
  lastPresentationUpdatedAt: number | null
  lastSlideIndex: number | null
  staleMessagesBlocked: number
  missedPongs: number
  disconnectCount: number
}

interface PresentationMessage {
  type: 'presentation_state'
  payload: PresentationState
}

interface ScreenConfigUpdatedMessage {
  type: 'screen_config_updated'
  payload: {
    screenId: number
    updatedAt: number
  }
}

interface BibleTopicsUpdatedMessage {
  type: 'bible_topics_updated'
  payload: {
    topicId: number
    updatedAt: number
  }
}

interface SlideTemplateUpdatedMessage {
  type: 'slide_template_updated'
  payload: {
    templateId: number
    updatedAt: number
  }
}

interface SlideTemplatePreviewMessage {
  type: 'slide_template_preview'
  payload: {
    templateId: number
    design: TemplateDesign | null
    updatedAt: number
  }
}

interface HighlightColorsUpdatedMessage {
  type: 'highlight_colors_updated'
  payload: {
    colors: Array<{
      id: number
      name: string
      color: string
      sortOrder: number
    }>
  }
}

interface SlideHighlightsUpdatedMessage {
  type: 'slide_highlights_updated'
  payload: {
    highlights: Array<{
      id: string
      start: number
      end: number
      highlight?: string
      bold?: boolean
      underline?: boolean
    }>
    updatedAt: number
  }
}

/** The server broadcasts this whenever a song's slides are saved. */
interface SongUpdatedMessage {
  type: 'song_updated'
  payload: {
    songId: number
    updatedAt: number
  }
}

interface SettingsUpdatedMessage {
  type: 'settings_updated'
  payload: {
    table: string
    key: string
    updatedAt: number
  }
}

interface MusicStateMessage {
  type: 'music_state'
  payload: {
    isPlaying: boolean
    currentTime: number
    duration: number
    volume: number
    isMuted: boolean
    queueOrder: 'in_order' | 'random' | 'most_played' | 'least_played'
    loop: boolean
    startAtZeroVolume: boolean
    currentIndex: number
    queueLength: number
    currentTrack: {
      id: number
      fileId: number
      path: string
      filename: string
      title?: string
      artist?: string
      album?: string
      duration?: number
    } | null
    queue: Array<{
      id: number
      fileId: number
      filename: string
      title?: string
      artist?: string
      duration?: number
    }>
    error: string | null
    updatedAt: number
  }
}

interface SidebarNavigationMessage {
  type: 'sidebar_navigation'
  payload: {
    route: string
    focusSearch: boolean
  }
}

/** A Drive sync cycle applied changes made on another device. */
interface SyncAppliedMessage {
  type: 'sync_applied'
  payload: {
    appliedCount: number
    updatedAt: number
  }
}

/** The sync service or the relay went down or came back (backend-status). */
interface BackendStatusMessage {
  type: 'backend_status'
  payload: BackendStatus
}

/** More of the church's library went in during its first sync. */
interface LibraryProgressMessage {
  type: 'library_progress'
}

/** What the database still fills in behind the pages (useLibraryLoading). */
interface LibraryLoadingMessage {
  type: 'library_loading'
  payload: LibraryLoading
}

/** A pairing code to show in the desktop app (local sockets only). */
interface LoginPairingRequestMessage {
  type: 'login_pairing_request'
  payload: {
    id: string
    userName: string
    code: string
    requesterIp: string
    expiresAt: number
  }
}

type MessageData =
  | PresentationMessage
  | ScreenConfigUpdatedMessage
  | SlideTemplatePreviewMessage
  | SlideTemplateUpdatedMessage
  | BibleTopicsUpdatedMessage
  | HighlightColorsUpdatedMessage
  | SlideHighlightsUpdatedMessage
  | SongUpdatedMessage
  | SettingsUpdatedMessage
  | MusicStateMessage
  | SidebarNavigationMessage
  | SyncAppliedMessage
  | BackendStatusMessage
  | LibraryLoadingMessage
  | LibraryProgressMessage
  | { type: 'schedule_automation'; payload: Record<string, unknown> }
  | { type: 'mixing_changed'; payload: { what: string; updatedAt: number } }
  | { type: 'schedule_picks'; payload: { scheduleId: number } }
  | { type: 'chat_changed'; payload: { updatedAt: number } }
  | { type: 'chat_keys_changed'; payload: { updatedAt: number } }
  | { type: 'proposals_changed'; payload: { updatedAt: number } }
  | { type: 'program_proposals_changed'; payload: { updatedAt: number } }
  | { type: 'schedule_changed'; payload: { scheduleId: number } }
  | { type: 'verse_loop_timer'; payload: Record<string, unknown> | null }
  | { type: 'translation_state'; payload: Record<string, unknown> }
  | { type: 'translation_audio_level'; payload: Record<string, unknown> }
  | { type: 'translation_transcription'; payload: Record<string, unknown> }
  | { type: 'translation_audio_output'; payload: Record<string, unknown> }
  | LoginPairingRequestMessage
  | { type: 'login_pairing_closed'; payload: { id: string } }
  | LivestreamMessage
  | { type: 'pong' }

// The phone app uses Tauri's WebSocket plugin, unless its WebRTC tunnel is
// open: then the browser's WebSocket, which the tunnel carries.
const usesTauriWebSocket = () => isMobile() && !isTunnelOpen()

// Ping configuration for connection health check
const PING_INTERVAL_MS = 3000 // Send ping every 3 seconds
const PONG_TIMEOUT_MS = 2000 // Wait 2 seconds for pong response
const MAX_MISSED_PONGS = 3 // After 3 missed pongs, consider connection dead

interface WebSocketContextValue {
  status: WebSocketStatus
  send: (message: Record<string, unknown>) => Promise<boolean>
  /** Opens the socket again as whoever is signed in now. */
  reopen: () => Promise<void>
  debugInfo: WebSocketDebugInfo
  songUpdateTimestamp: number | null
}

const WebSocketContext = createContext<WebSocketContextValue | null>(null)

export function WebSocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  // For native WebSocket (desktop/browser)
  const nativeWsRef = useRef<WebSocket | null>(null)
  // For Tauri WebSocket (mobile)
  const tauriWsRef = useRef<TauriWebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const pongTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const missedPongsRef = useRef(0)
  const disconnectCountRef = useRef(0)
  const hasCountedDisconnectRef = useRef(false)
  /** Whether a socket was open before: the next open follows a gap. */
  const hasConnectedRef = useRef(false)
  const [status, setStatus] = useState<WebSocketStatus>('disconnected')
  const [songUpdateTimestamp, setSongUpdateTimestamp] = useState<number | null>(
    null,
  )
  const isConnectingRef = useRef(false)

  // Debug info state
  const [debugInfo, setDebugInfo] = useState<WebSocketDebugInfo>({
    status: 'disconnected',
    url: null,
    messageCount: 0,
    presentationStateCount: 0,
    lastMessageAt: null,
    lastPresentationUpdatedAt: null,
    lastSlideIndex: null,
    staleMessagesBlocked: 0,
    missedPongs: 0,
    disconnectCount: 0,
  })

  const handleMessage = useCallback(
    (messageData: string) => {
      try {
        const data = JSON.parse(messageData) as MessageData

        if (data.type === 'pong') {
          // Reset missed pongs counter on successful pong
          missedPongsRef.current = 0
          setDebugInfo((prev) => ({ ...prev, missedPongs: 0 }))
          // Clear pong timeout
          if (pongTimeoutRef.current) {
            clearTimeout(pongTimeoutRef.current)
            pongTimeoutRef.current = null
          }
          return
        }

        // Update debug info for all non-pong messages
        setDebugInfo((prev) => ({
          ...prev,
          messageCount: prev.messageCount + 1,
          lastMessageAt: Date.now(),
        }))

        if (data.type === 'presentation_state') {
          logger.debug(
            `Received presentation_state: updatedAt=${data.payload.updatedAt}, isHidden=${data.payload.isHidden}`,
          )
          const wasApplied = updateStateIfNewer(queryClient, data.payload)
          logger.debug(
            `WebSocket state update ${wasApplied ? 'APPLIED' : 'REJECTED (stale)'}`,
          )

          // Extract slide index from temporary content if present
          let slideIndex: number | null = null
          if (data.payload.temporaryContent?.type === 'song') {
            slideIndex = data.payload.temporaryContent.data.currentSlideIndex
          }

          setDebugInfo((prev) => ({
            ...prev,
            presentationStateCount: prev.presentationStateCount + 1,
            lastPresentationUpdatedAt: data.payload.updatedAt,
            lastSlideIndex: slideIndex,
            staleMessagesBlocked: wasApplied
              ? prev.staleMessagesBlocked
              : prev.staleMessagesBlocked + 1,
          }))
        }

        if (data.type === 'screen_config_updated') {
          // The list carries the per-screen switches (close on hide, always on
          // top, …), so a change made in another window has to land here too —
          // the hooks acting on those flags read the list, not one screen.
          // The key covers each screen's own query as well.
          reloadQueries(queryClient, screensQueryKey)
        }

        if (data.type === 'slide_template_updated') {
          reloadQueries(queryClient, slideTemplatesQueryKey)
        }

        // A topic's or a passage's template changed on another computer
        if (data.type === 'bible_topics_updated') {
          reloadQueries(queryClient, BIBLE_TOPICS_QUERY_KEY)
        }

        if (data.type === 'slide_template_preview') {
          applyTemplatePreview(
            queryClient,
            data.payload.templateId,
            data.payload.design,
          )
        }

        if (data.type === 'settings_updated') {
          if (data.payload.key === USAGE_DATA_SETTING) {
            void refreshConsent()
            queryClient.invalidateQueries({ queryKey: ['analytics'] })
          }

          // Force immediate refetch when settings are updated
          if (data.payload.key === 'selected_bible_translations') {
            queryClient.refetchQueries({
              queryKey: ['settings', 'selected_bible_translations'],
            })
            queryClient.refetchQueries({
              queryKey: ['bible'],
            })
          }

          if (data.payload.key === 'global_keyboard_shortcuts') {
            queryClient.invalidateQueries({
              queryKey: ['app_settings', 'global_keyboard_shortcuts'],
            })
          }
        }

        if (data.type === 'song_updated') {
          // Invalidate the specific song query to trigger refetch
          queryClient.invalidateQueries({
            queryKey: ['song', data.payload.songId],
          })
          // Refetch every song list, the Game cântări one included. Never
          // reset it: a reset drops the loaded pages, so the page scrolled
          // back to the top after each saved gama (T-076). A refetch keeps
          // them on screen and still brings newly presented songs to the top.
          queryClient.invalidateQueries({
            queryKey: ['songs'],
          })
          // Invalidate all schedule queries to update slides in schedule panels
          queryClient.invalidateQueries({
            queryKey: ['schedule'],
          })
          // Update timestamp to trigger refetch in components that use queue data
          setSongUpdateTimestamp(data.payload.updatedAt)

          // Sync temporary content slides when the presented song is edited
          const state = queryClient.getQueryData<PresentationState>(
            presentationStateQueryKey,
          )
          if (
            state?.temporaryContent?.type === 'song' &&
            state.temporaryContent.data.songId === data.payload.songId
          ) {
            // Wait for the song query to resolve with fresh data, then update temp content
            queryClient
              .refetchQueries({ queryKey: ['song', data.payload.songId] })
              .then(() => {
                const freshSong = queryClient.getQueryData<{
                  slides: Array<{
                    id: number
                    content: string
                    chords: ChordMapping[] | null
                    sortOrder: number
                    styleOverrides: SlideStyleOverride | null
                  }>
                }>(['song', data.payload.songId])
                const currentState =
                  queryClient.getQueryData<PresentationState>(
                    presentationStateQueryKey,
                  )
                if (
                  !freshSong?.slides ||
                  currentState?.temporaryContent?.type !== 'song' ||
                  currentState.temporaryContent.data.songId !==
                    data.payload.songId
                )
                  return

                const updatedSlides =
                  currentState.temporaryContent.data.slides.map((tempSlide) => {
                    const fresh = freshSong.slides.find(
                      (s) => s.id === tempSlide.id,
                    )
                    // Everything the projection renders per slide has to be
                    // carried over, not just the lyrics: an edited font size or
                    // a bolded word must reach the live screens too.
                    return fresh
                      ? {
                          ...tempSlide,
                          content: fresh.content,
                          chords: fresh.chords,
                          styleOverrides: fresh.styleOverrides,
                        }
                      : tempSlide
                  })

                queryClient.setQueryData<PresentationState>(
                  presentationStateQueryKey,
                  {
                    ...currentState,
                    temporaryContent: {
                      ...currentState.temporaryContent,
                      data: {
                        ...currentState.temporaryContent.data,
                        slides: updatedSlides,
                      },
                    },
                  },
                )
              })
              .catch(() => {
                // Ignore - song query will eventually resolve
              })
          }
        }

        if (data.type === 'slide_highlights_updated') {
          queryClient.setQueryData(
            slideHighlightsQueryKey,
            data.payload.highlights,
          )
        }

        if (data.type === 'music_state') {
          queryClient.setQueryData(['music', 'playerState'], data.payload)
        }

        if (data.type === 'backend_status') {
          // The sync service or the relay went down or came back.
          queryClient.setQueryData(backendStatusQueryKey, data.payload)
        }

        if (data.type === 'library_loading') {
          applyLibraryLoading(queryClient, data.payload)
        }

        if (data.type === 'library_progress') {
          applyLibraryProgress(queryClient)
        }

        if (data.type === 'sync_applied') {
          // Remote library changes were applied locally: refresh songs and
          // schedules (lists + open detail views) and the sync badges/status.
          queryClient.invalidateQueries({ queryKey: ['songs'] })
          queryClient.invalidateQueries({ queryKey: ['song'] })
          queryClient.invalidateQueries({ queryKey: ['schedules'] })
          queryClient.invalidateQueries({ queryKey: ['schedule'] })
          queryClient.invalidateQueries({ queryKey: ['sync'] })
        }

        if (data.type === 'mixing_changed') {
          // The mixer changed (its connection, a strip, a mix or a change
          // logged): the console's data stays behind /api/mixing, so the
          // Mixing page reads what it shows again from there.
          queryClient.invalidateQueries({ queryKey: ['mixing'] })
        }

        if (data.type === 'schedule_automation') {
          // The presentation runner moved on, started or stopped (the query
          // of the schedules feature's useScheduleAutomation).
          queryClient.setQueryData(['scheduleAutomation'], data.payload)
        }

        if (data.type === 'verse_loop_timer') {
          // A verse slideshow's timer started, changed speed or stopped (the
          // bible feature's useVerseLoopTimer).
          queryClient.setQueryData(['verseLoopTimer'], data.payload)
        }

        if (data.type === 'proposals_changed') {
          // A proposal was sent, answered or withdrawn: read them again
          // (the proposals feature's PROPOSALS_KEY), as this user may.
          queryClient.invalidateQueries({ queryKey: ['proposals'] })
        }

        if (data.type === 'program_proposals_changed') {
          // A change to a program was proposed, answered or withdrawn: read
          // them again (the program-proposals feature's key), as this user may.
          queryClient.invalidateQueries({ queryKey: ['program-proposals'] })
        }

        if (data.type === 'schedule_changed') {
          // An approved proposal changed a program: pages showing it read it.
          queryClient.invalidateQueries({
            queryKey: ['schedule', data.payload.scheduleId],
          })
          queryClient.invalidateQueries({ queryKey: ['schedules'] })
        }

        if (data.type === 'schedule_picks') {
          // A presentation picked its random verses and videos again.
          queryClient.invalidateQueries({
            queryKey: ['schedule', data.payload.scheduleId],
          })
        }

        if (data.type === 'chat_changed') {
          // A message was sent (features/chat asks for the new ones), maybe
          // while a room's first load, read before it, is on its way.
          reloadQueries(queryClient, CHAT_QUERY_KEY)
        }

        if (data.type === 'chat_keys_changed') {
          // A new generation of the chat key (a device or user removed)
          reloadQueries(queryClient, CHAT_KEYS_QUERY_KEY)
        }

        if (data.type === 'sidebar_navigation') {
          window.dispatchEvent(
            new CustomEvent('sidebar-navigation', {
              detail: {
                route: data.payload.route,
                focusSearch: data.payload.focusSearch,
              },
            }),
          )
        }

        // OBS, YouTube and the stream (features/livestream).
        if (isLivestreamMessage(data)) applyLivestreamMessage(queryClient, data)

        // Handle live translation messages
        if (
          data.type === 'translation_state' ||
          data.type === 'translation_audio_level' ||
          data.type === 'translation_transcription' ||
          data.type === 'translation_audio_output'
        ) {
          window.dispatchEvent(
            new CustomEvent('live-translation-message', {
              detail: data,
            }),
          )
        }

        if (
          data.type === 'login_pairing_request' ||
          data.type === 'login_pairing_closed'
        ) {
          window.dispatchEvent(
            new CustomEvent('login-pairing-message', { detail: data }),
          )
        }
      } catch {
        // Failed to parse message
      }
    },
    [queryClient],
  )

  const connectNative = useCallback(() => {
    if (nativeWsRef.current?.readyState === WebSocket.OPEN) {
      return
    }

    const wsUrl = buildWsUrl()
    if (!wsUrl) {
      setStatus('error')
      setDebugInfo((prev) => ({ ...prev, status: 'error' }))
      return
    }

    setStatus('connecting')
    setDebugInfo((prev) => ({
      ...prev,
      status: 'connecting',
      url: withoutToken(wsUrl),
    }))

    try {
      const ws = new WebSocket(wsUrl)
      nativeWsRef.current = ws

      ws.onopen = () => {
        setStatus('connected')
        missedPongsRef.current = 0
        disconnectCountRef.current = 0
        hasCountedDisconnectRef.current = false
        setDebugInfo((prev) => ({
          ...prev,
          status: 'connected',
          missedPongs: 0,
          disconnectCount: 0,
        }))

        // Note: We no longer invalidate presentation state on WebSocket reconnection
        // because it causes race conditions with mutations.
        // WebSocket updates will provide real-time state updates, and the
        // refetchInterval in usePresentationState provides fallback polling.

        reloadMissedBeforeListening(queryClient)
        if (hasConnectedRef.current) refreshLibraryAfterGap(queryClient)
        hasConnectedRef.current = true

        // Start ping interval with 3-strike rule
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }))

            // Start timeout to wait for pong
            pongTimeoutRef.current = setTimeout(() => {
              missedPongsRef.current++
              setDebugInfo((prev) => ({
                ...prev,
                missedPongs: missedPongsRef.current,
              }))
              logger.debug(
                `Missed pong ${missedPongsRef.current}/${MAX_MISSED_PONGS}`,
              )

              if (missedPongsRef.current >= MAX_MISSED_PONGS) {
                logger.debug('Connection lost - 3 pongs missed')
                if (!hasCountedDisconnectRef.current) {
                  hasCountedDisconnectRef.current = true
                  disconnectCountRef.current++
                  setDebugInfo((prev) => ({
                    ...prev,
                    disconnectCount: disconnectCountRef.current,
                  }))
                }
                setStatus('disconnected')

                if (pingIntervalRef.current) {
                  clearInterval(pingIntervalRef.current)
                  pingIntervalRef.current = null
                }

                ws.close()
              }
            }, PONG_TIMEOUT_MS)
          }
        }, PING_INTERVAL_MS)
      }

      ws.onmessage = (event) => {
        handleMessage(event.data)
      }

      ws.onerror = () => {
        missedPongsRef.current++
        if (!hasCountedDisconnectRef.current) {
          hasCountedDisconnectRef.current = true
          disconnectCountRef.current++
        }
        setStatus('error')
        setDebugInfo((prev) => ({
          ...prev,
          status: 'error',
          missedPongs: missedPongsRef.current,
          disconnectCount: disconnectCountRef.current,
        }))

        if (!reconnectTimeoutRef.current) {
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectTimeoutRef.current = null
            connectNative()
          }, 3000)
        }
      }

      ws.onclose = () => {
        if (!hasCountedDisconnectRef.current) {
          hasCountedDisconnectRef.current = true
          disconnectCountRef.current++
        }
        setStatus('disconnected')
        setDebugInfo((prev) => ({
          ...prev,
          status: 'disconnected',
          disconnectCount: disconnectCountRef.current,
        }))

        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current)
          pingIntervalRef.current = null
        }

        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current)
          pongTimeoutRef.current = null
        }

        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current)
          reconnectTimeoutRef.current = null
        }

        reconnectTimeoutRef.current = setTimeout(() => {
          reconnectTimeoutRef.current = null
          connectNative()
        }, 3000)
      }
    } catch {
      missedPongsRef.current++
      if (!hasCountedDisconnectRef.current) {
        hasCountedDisconnectRef.current = true
        disconnectCountRef.current++
      }
      setStatus('error')
      setDebugInfo((prev) => ({
        ...prev,
        status: 'error',
        missedPongs: missedPongsRef.current,
        disconnectCount: disconnectCountRef.current,
      }))

      reconnectTimeoutRef.current = setTimeout(() => {
        reconnectTimeoutRef.current = null
        connectNative()
      }, 5000)
    }
  }, [handleMessage, queryClient])

  const connectTauri = useCallback(async () => {
    if (isConnectingRef.current) {
      return
    }

    if (tauriWsRef.current) {
      return
    }

    isConnectingRef.current = true

    const wsUrl = buildWsUrl()
    if (!wsUrl) {
      setStatus('error')
      isConnectingRef.current = false
      return
    }

    setStatus('connecting')
    setDebugInfo((prev) => ({
      ...prev,
      status: 'connecting',
      url: withoutToken(wsUrl),
    }))

    try {
      const ws = await TauriWebSocket.connect(wsUrl)
      tauriWsRef.current = ws
      isConnectingRef.current = false

      setStatus('connected')
      missedPongsRef.current = 0
      disconnectCountRef.current = 0
      hasCountedDisconnectRef.current = false
      setDebugInfo((prev) => ({
        ...prev,
        status: 'connected',
        missedPongs: 0,
        disconnectCount: 0,
      }))

      // Note: We no longer invalidate presentation state on WebSocket reconnection
      // because it causes race conditions with mutations.
      // WebSocket updates will provide real-time state updates, and the
      // refetchInterval in usePresentationState provides fallback polling.

      reloadMissedBeforeListening(queryClient)
      if (hasConnectedRef.current) refreshLibraryAfterGap(queryClient)
      hasConnectedRef.current = true

      // Listen for messages and connection events
      ws.addListener((message) => {
        // Handle close event from Tauri WebSocket
        if (message.type === 'Close') {
          logger.debug('Tauri WebSocket closed')
          if (!hasCountedDisconnectRef.current) {
            hasCountedDisconnectRef.current = true
            disconnectCountRef.current++
          }
          setStatus('disconnected')
          setDebugInfo((prev) => ({
            ...prev,
            status: 'disconnected',
            disconnectCount: disconnectCountRef.current,
          }))
          tauriWsRef.current = null

          if (pingIntervalRef.current) {
            clearInterval(pingIntervalRef.current)
            pingIntervalRef.current = null
          }

          if (pongTimeoutRef.current) {
            clearTimeout(pongTimeoutRef.current)
            pongTimeoutRef.current = null
          }

          // Reconnect after delay
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectTimeoutRef.current = null
            connectTauri()
          }, 3000)
          return
        }

        // Handle text/binary messages
        if (typeof message.data === 'string') {
          handleMessage(message.data)
        } else if (message.data instanceof ArrayBuffer) {
          const text = new TextDecoder().decode(message.data)
          handleMessage(text)
        }
      })

      // Helper function to handle connection loss
      const handleConnectionLost = async () => {
        logger.debug('Connection lost - 3 pongs missed')
        if (!hasCountedDisconnectRef.current) {
          hasCountedDisconnectRef.current = true
          disconnectCountRef.current++
        }
        setStatus('disconnected')
        setDebugInfo((prev) => ({
          ...prev,
          status: 'disconnected',
          disconnectCount: disconnectCountRef.current,
        }))

        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current)
          pingIntervalRef.current = null
        }

        if (pongTimeoutRef.current) {
          clearTimeout(pongTimeoutRef.current)
          pongTimeoutRef.current = null
        }

        if (tauriWsRef.current) {
          try {
            await tauriWsRef.current.disconnect()
          } catch {
            // Ignore disconnect errors
          }
          tauriWsRef.current = null
        }

        // Reconnect after delay
        reconnectTimeoutRef.current = setTimeout(() => {
          reconnectTimeoutRef.current = null
          connectTauri()
        }, 3000)
      }

      // Start ping interval with 3-strike rule
      pingIntervalRef.current = setInterval(async () => {
        if (tauriWsRef.current) {
          try {
            await tauriWsRef.current.send(JSON.stringify({ type: 'ping' }))

            // Start timeout to wait for pong
            pongTimeoutRef.current = setTimeout(() => {
              missedPongsRef.current++
              setDebugInfo((prev) => ({
                ...prev,
                missedPongs: missedPongsRef.current,
              }))
              logger.debug(
                `Missed pong ${missedPongsRef.current}/${MAX_MISSED_PONGS}`,
              )

              if (missedPongsRef.current >= MAX_MISSED_PONGS) {
                handleConnectionLost()
              }
            }, PONG_TIMEOUT_MS)
          } catch {
            // Ping send failed - count as missed pong
            missedPongsRef.current++
            setDebugInfo((prev) => ({
              ...prev,
              missedPongs: missedPongsRef.current,
            }))
            logger.debug(
              `Ping send failed ${missedPongsRef.current}/${MAX_MISSED_PONGS}`,
            )

            if (missedPongsRef.current >= MAX_MISSED_PONGS) {
              handleConnectionLost()
            }
          }
        }
      }, PING_INTERVAL_MS)
    } catch {
      isConnectingRef.current = false
      missedPongsRef.current++
      if (!hasCountedDisconnectRef.current) {
        hasCountedDisconnectRef.current = true
        disconnectCountRef.current++
      }
      setStatus('error')
      setDebugInfo((prev) => ({
        ...prev,
        status: 'error',
        missedPongs: missedPongsRef.current,
        disconnectCount: disconnectCountRef.current,
      }))

      // Retry connection
      reconnectTimeoutRef.current = setTimeout(() => {
        reconnectTimeoutRef.current = null
        connectTauri()
      }, 3000)
    }
  }, [handleMessage, queryClient])

  const connect = useCallback(() => {
    if (usesTauriWebSocket()) {
      connectTauri()
    } else {
      connectNative()
    }
  }, [connectTauri, connectNative])

  const disconnect = useCallback(async () => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
      reconnectTimeoutRef.current = null
    }

    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current)
      pingIntervalRef.current = null
    }

    if (pongTimeoutRef.current) {
      clearTimeout(pongTimeoutRef.current)
      pongTimeoutRef.current = null
    }

    if (usesTauriWebSocket()) {
      if (tauriWsRef.current) {
        try {
          await tauriWsRef.current.disconnect()
        } catch {
          // Failed to disconnect
        }
        tauriWsRef.current = null
      }
    } else {
      if (nativeWsRef.current) {
        nativeWsRef.current.close()
        nativeWsRef.current = null
      }
    }
  }, [])

  const send = useCallback(async (message: Record<string, unknown>) => {
    const messageStr = JSON.stringify(message)

    if (usesTauriWebSocket()) {
      if (tauriWsRef.current) {
        try {
          await tauriWsRef.current.send(messageStr)
          return true
        } catch {
          return false
        }
      }
    } else {
      if (nativeWsRef.current?.readyState === WebSocket.OPEN) {
        nativeWsRef.current.send(messageStr)
        return true
      }
    }

    return false
  }, [])

  // Use refs for connect/disconnect to avoid dependency array issues
  const connectRef = useRef(connect)
  const disconnectRef = useRef(disconnect)
  connectRef.current = connect
  disconnectRef.current = disconnect

  // A socket signs in when it opens: another account opens a new one now,
  // without the old one's close scheduling a reconnect of its own.
  const reopen = useCallback(async () => {
    const native = nativeWsRef.current
    if (native) {
      native.onclose = null
      native.onerror = null
    }
    await disconnectRef.current()
    connectRef.current()
  }, [])

  // Connect on mount, disconnect on unmount
  useEffect(() => {
    connectRef.current()

    return () => {
      disconnectRef.current()
    }
  }, []) // Empty dependency - only run on mount/unmount

  const value = useMemo(
    () => ({
      status,
      send,
      reopen,
      debugInfo,
      songUpdateTimestamp,
    }),
    [status, send, reopen, debugInfo, songUpdateTimestamp],
  )

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  )
}

export function useWebSocketContext() {
  const context = useContext(WebSocketContext)
  if (!context) {
    throw new Error(
      'useWebSocketContext must be used within a WebSocketProvider',
    )
  }
  return context
}

/**
 * Hook to get the song update timestamp.
 * Use this to trigger refetches when a song is updated via WebSocket.
 * This is a lightweight hook that avoids the re-renders from debug info updates.
 */
export function useSongUpdateTimestamp() {
  const context = useContext(WebSocketContext)
  return context?.songUpdateTimestamp ?? null
}
