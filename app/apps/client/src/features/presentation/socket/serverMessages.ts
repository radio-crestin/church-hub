import type { BackendStatus } from '~/features/backend-status/service/backendStatus'
import type { BackupJob } from '~/features/backup/progress/service/backupJob'
import type { InterruptedSlide } from '~/features/interrupted-slide/types'
import type { LivestreamMessage } from '~/features/livestream/socket/types'
import type { LevelsFrame, RtaFrame } from '~/features/mixing/meters/types'
import type { RecordingLiveFrame } from '~/features/mixing/recordings/types'
import type { ServerPlayerState } from '~/features/music/types'
import type { MovingBackgroundState } from '~/features/slide-templates/moving-backgrounds/service/movingBackgrounds'
import type { TemplateDesign } from '~/features/slide-templates/utils/applyTemplatePreview'
import type { SongShowState } from '~/features/song-music/types'
import type { LibraryLoading } from '~/features/sync/hooks/useLibraryLoading'
import type { PresentationState, ScreenSize } from '../types'

/** Any message as it comes, for a feature that reads its own (livestream). */
export interface ServerMessage {
  type: string
  payload?: unknown
}

/** The answer to a ping; an older server's has no `now`. */
export interface PongMessage {
  type: 'pong'
  /** The church computer's clock as it answered (epoch ms). */
  now?: number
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
    /** Only this screen draws it; without it, every screen on the template. */
    screenId?: number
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
      underlineColor?: string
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

/** A song's chord versions, or someone's pick of one, changed. */
interface ChordVersionsUpdatedMessage {
  type: 'chord_versions_updated'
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
  payload: ServerPlayerState
}

/** The music's volume as it moves; the whole state follows once it rests. */
interface MusicVolumeMessage {
  type: 'music_volume'
  payload: { volume: number }
}

interface SidebarNavigationMessage {
  type: 'sidebar_navigation'
  payload: {
    route: string
    focusSearch: boolean
  }
}

/** The size each open screen's window draws at (useScreenSize). */
interface ScreenSizesMessage {
  type: 'screen_sizes'
  payload: Record<number, ScreenSize>
}

/** An import, a song source's sync or a restore changed many songs. */
interface SongsChangedMessage {
  type: 'songs_changed'
}

/** A sync cycle applied changes made on another device. */
interface SyncAppliedMessage {
  type: 'sync_applied'
  payload: {
    appliedCount: number
    updatedAt: number
  }
}

/** Church Hub Cloud's sign-in or connection changed on the church computer. */
interface CloudAccountChangedMessage {
  type: 'cloud_account_changed'
  payload: { updatedAt: number }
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

/** What the server pushes on the socket, by its `type`. */
export type ServerMessageData =
  | PresentationMessage
  | ScreenConfigUpdatedMessage
  | SlideTemplatePreviewMessage
  | SlideTemplateUpdatedMessage
  | BibleTopicsUpdatedMessage
  | HighlightColorsUpdatedMessage
  | SlideHighlightsUpdatedMessage
  | SongUpdatedMessage
  | ChordVersionsUpdatedMessage
  | SettingsUpdatedMessage
  | MusicStateMessage
  | MusicVolumeMessage
  | SidebarNavigationMessage
  | ScreenSizesMessage
  | SongsChangedMessage
  | SyncAppliedMessage
  | CloudAccountChangedMessage
  | BackendStatusMessage
  | LibraryLoadingMessage
  | LibraryProgressMessage
  | { type: 'schedule_automation'; payload: Record<string, unknown> }
  | { type: 'song_show'; payload: SongShowState }
  | {
      type: 'mixing_changed'
      payload: { what: string; targets?: string[]; updatedAt: number }
    }
  | { type: 'automations_changed'; payload: { updatedAt: number } }
  | { type: 'mixing_meters'; payload: LevelsFrame }
  | { type: 'mixing_rta'; payload: RtaFrame }
  | { type: 'mixing_recording_live'; payload: RecordingLiveFrame }
  | { type: 'schedule_picks'; payload: { scheduleId: number } }
  | { type: 'interrupted_slide'; payload: InterruptedSlide | null }
  | { type: 'verse_loop_timer'; payload: Record<string, unknown> | null }
  | { type: 'translation_state'; payload: Record<string, unknown> }
  | { type: 'translation_audio_level'; payload: Record<string, unknown> }
  | { type: 'translation_transcription'; payload: Record<string, unknown> }
  | { type: 'translation_audio_output'; payload: Record<string, unknown> }
  | LoginPairingRequestMessage
  | { type: 'login_pairing_closed'; payload: { id: string } }
  /** A ping's answer, with the church computer's clock (serverClock.ts). */
  | PongMessage
  | { type: 'backup_job'; payload: BackupJob }
  | { type: 'moving_background'; payload: MovingBackgroundState }
  | { type: 'notifications_changed'; payload: { updatedAt: number } }
  | { type: 'chat_changed'; payload: { updatedAt: number } }
  | { type: 'chat_keys_changed'; payload: { updatedAt: number } }
  | { type: 'proposals_changed'; payload: { updatedAt: number } }
  | { type: 'program_proposals_changed'; payload: { updatedAt: number } }
  | { type: 'schedule_changed'; payload: { scheduleId: number } }
  | LivestreamMessage
