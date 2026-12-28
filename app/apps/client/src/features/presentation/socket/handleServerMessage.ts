import type { QueryClient } from '@tanstack/react-query'

import { AUTOMATIONS_QUERY_KEY } from '~/features/automations/constants'
import { backendStatusQueryKey } from '~/features/backend-status/hooks/useBackendStatus'
import { cloudBackupQueryKey } from '~/features/backup/cloud/hooks/useCloudBackupQueries'
import { BACKUP_JOB_QUERY_KEY } from '~/features/backup/progress/service/backupJob'
import { BIBLE_TOPICS_QUERY_KEY } from '~/features/bible/topics/hooks/useBibleTopics'
import { CHAT_QUERY_KEY } from '~/features/chat/constants'
import { CHAT_KEYS_QUERY_KEY } from '~/features/chat-keys/constants'
import { chordVersionsQueryKey } from '~/features/chord-versions/hooks/useChordVersions'
import { interruptedSlideKey } from '~/features/interrupted-slide/hooks/interruptedSlideKey'
import {
  applyLivestreamMessage,
  isLivestreamMessage,
} from '~/features/livestream/socket/applyLivestreamMessage'
import { readMessageAgain } from '~/features/livestream/socket/readMessageAgain'
import { receiveMeterFrame } from '~/features/mixing/meters/service/meterStore'
import { receiveRecordingLive } from '~/features/mixing/recordings/service/recordingLiveStore'
import { refreshMixingQueries } from '~/features/mixing/utils/refreshMixingQueries'
import { playerStateQuery } from '~/features/music/hooks/playerStateQuery'
import { applyMusicState } from '~/features/music/service/applyMusicState'
import { NOTIFICATIONS_QUERY_KEY } from '~/features/notifications/service/notificationsApi'
import { slideTemplatesQueryKey } from '~/features/slide-templates/hooks/useSlideTemplates'
import { applyMovingBackground } from '~/features/slide-templates/moving-backgrounds/hooks/useMovingBackground'
import { applyTemplatePreview } from '~/features/slide-templates/utils/applyTemplatePreview'
import { songMusicKeys } from '~/features/song-music/service/songMusicKeys'
import { refreshConsent } from '~/posthog'
import { createLogger } from '~/utils/logger'
import { applySongUpdated } from './applySongUpdated'
import type { ServerMessage, ServerMessageData } from './serverMessages'
import { updateSocketInfo } from './socketStore'
import { USAGE_DATA_SETTING } from '../../../../../server/src/service/analytics/usageDataSetting'
import { COUNTDOWN_SETTING } from '../../../../../server/src/service/countdown/countdownSetting'
import { MESSAGE_TEMPLATE_SETTING } from '../../../../../server/src/service/livestream/message/messageTemplateSetting'
import { SHOW_SUNG_MARKS_SETTING } from '../../../../../server/src/service/schedules/sungMarksSetting'
import { updateStateIfNewer } from '../hooks/usePresentationControls'
import { screensQueryKey } from '../hooks/useScreens'
import { slideHighlightsQueryKey } from '../hooks/useSlideHighlights'
import { applyLibraryLoading } from '../utils/applyLibraryLoading'
import { applyLibraryProgress } from '../utils/applyLibraryProgress'
import { readSongsAgain } from '../utils/readSongsAgain'
import { reloadQueries } from '../utils/reloadQueries'

const logger = createLogger('WebSocket')

/** Messages other features listen for as window events. */
const WINDOW_EVENTS: Record<string, string> = {
  translation_state: 'live-translation-message',
  translation_audio_level: 'live-translation-message',
  translation_transcription: 'live-translation-message',
  translation_audio_output: 'live-translation-message',
  login_pairing_request: 'login-pairing-message',
  login_pairing_closed: 'login-pairing-message',
}

/**
 * Applies one pushed message to the window: mostly into the query cache, in
 * place where it carries the data, otherwise by reading the changed query
 * again. The socket's state (socketStore) counts it for the debug panel.
 */
export function handleServerMessage(
  queryClient: QueryClient,
  message: ServerMessage,
): void {
  // Meter frames come 20 times a second: they go to the meter store,
  // outside React, and never render the app.
  const frame = message as ServerMessageData
  if (frame.type === 'mixing_meters' || frame.type === 'mixing_rta') {
    receiveMeterFrame(frame)
    return
  }
  if (frame.type === 'mixing_recording_live') {
    receiveRecordingLive(frame.payload)
    return
  }
  updateSocketInfo((info) => ({
    messageCount: info.messageCount + 1,
    lastMessageAt: Date.now(),
  }))
  // OBS, YouTube and the stream (features/livestream).
  if (isLivestreamMessage(message)) {
    applyLivestreamMessage(queryClient, message)
    return
  }
  const windowEvent = WINDOW_EVENTS[message.type]
  if (windowEvent) {
    window.dispatchEvent(new CustomEvent(windowEvent, { detail: message }))
    return
  }

  const data = message as ServerMessageData
  switch (data.type) {
    case 'presentation_state': {
      const applied = updateStateIfNewer(queryClient, data.payload)
      // The state carries the slide's highlights as saved: hiding the slide
      // clears them with no highlights message of its own.
      if (applied && data.payload.slideHighlights) {
        queryClient.setQueryData(
          slideHighlightsQueryKey,
          data.payload.slideHighlights,
        )
      }
      logger.debug(
        `presentation_state updatedAt=${data.payload.updatedAt} ${applied ? 'applied' : 'rejected (stale)'}`,
      )
      const content = data.payload.temporaryContent
      updateSocketInfo((info) => ({
        presentationStateCount: info.presentationStateCount + 1,
        lastPresentationUpdatedAt: data.payload.updatedAt,
        lastSlideIndex:
          content?.type === 'song' ? content.data.currentSlideIndex : null,
        staleMessagesBlocked: info.staleMessagesBlocked + (applied ? 0 : 1),
      }))
      break
    }
    case 'interrupted_slide':
      queryClient.setQueryData(interruptedSlideKey, data.payload)
      break
    case 'screen_config_updated':
      // The list carries the per-screen switches (close on hide, always on
      // top, …), so a change made in another window lands here too; the
      // key covers each screen's own query as well.
      void reloadQueries(queryClient, screensQueryKey)
      break
    case 'screen_sizes':
      updateSocketInfo({ screenSizes: data.payload })
      break
    case 'slide_template_updated':
      void reloadQueries(queryClient, slideTemplatesQueryKey)
      break
    case 'moving_background':
      applyMovingBackground(queryClient, data.payload)
      break
    case 'bible_topics_updated':
      // A topic's or a passage's template changed on another computer
      void reloadQueries(queryClient, BIBLE_TOPICS_QUERY_KEY)
      break
    case 'slide_template_preview':
      applyTemplatePreview(
        queryClient,
        data.payload.templateId,
        data.payload.design,
        data.payload.screenId,
      )
      break
    case 'settings_updated':
      applySettingUpdated(queryClient, data.payload.key)
      break
    case 'song_updated':
      updateSocketInfo({ songUpdatedAt: data.payload.updatedAt })
      void applySongUpdated(queryClient, data.payload.songId)
      // Versions lay their chords on the song's slides as they are now.
      void queryClient.invalidateQueries({
        queryKey: chordVersionsQueryKey(data.payload.songId),
      })
      break
    case 'chord_versions_updated':
      void queryClient.invalidateQueries({
        queryKey: chordVersionsQueryKey(data.payload.songId),
      })
      break
    case 'slide_highlights_updated':
      queryClient.setQueryData(slideHighlightsQueryKey, data.payload.highlights)
      break
    case 'music_state':
      applyMusicState(queryClient, data.payload)
      break
    case 'music_volume':
      queryClient.setQueryData(
        playerStateQuery.queryKey,
        (state) => state && { ...state, ...data.payload },
      )
      break
    case 'backend_status':
      // The sync service or the relay went down or came back.
      queryClient.setQueryData(backendStatusQueryKey, data.payload)
      break
    case 'library_loading':
      applyLibraryLoading(queryClient, data.payload)
      break
    case 'library_progress':
      applyLibraryProgress(queryClient)
      break
    case 'songs_changed':
      readSongsAgain(queryClient)
      break
    case 'sync_applied':
      // Remote library changes were applied locally: the sync badges too.
      readSongsAgain(queryClient)
      void queryClient.invalidateQueries({ queryKey: ['sync'] })
      break
    case 'backup_job':
      // A backup or a restore went on (useBackupJob); one that ended changed
      // the Backup page's lists and dates.
      queryClient.setQueryData(BACKUP_JOB_QUERY_KEY, data.payload)
      if (data.payload.status !== 'running') {
        void queryClient.invalidateQueries({ queryKey: ['backup'] })
      }
      break
    case 'cloud_account_changed':
      // Signed in or out of Church Hub Cloud, or connected to it, in any
      // window: what each says of it (an invitation's form, the settings,
      // the backups) reads again.
      void queryClient.invalidateQueries({ queryKey: ['sync'] })
      void queryClient.invalidateQueries({ queryKey: cloudBackupQueryKey })
      break
    case 'notifications_changed':
      void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY })
      break
    case 'mixing_changed':
      // The mixer changed (its connection, a strip, a block's parameters, a
      // mix or a change logged): the Mixing page reads again only what
      // changed, from /api/mixing.
      refreshMixingQueries(queryClient, data.payload)
      break
    case 'automations_changed':
      // An automation was set, switched, paused or did something: the
      // Automations page reads itself again, from /api/automations.
      void queryClient.invalidateQueries({ queryKey: AUTOMATIONS_QUERY_KEY })
      break
    case 'schedule_automation':
      // The presentation runner moved on, started or stopped
      // (useScheduleAutomation).
      queryClient.setQueryData(['scheduleAutomation'], data.payload)
      break
    case 'song_show':
      // The player's song went up, moved on or came down (useSongShow).
      queryClient.setQueryData(songMusicKeys.show, data.payload)
      break
    case 'verse_loop_timer':
      // A verse slideshow's timer started, changed speed or stopped
      // (useVerseLoopTimer).
      queryClient.setQueryData(['verseLoopTimer'], data.payload)
      break
    case 'schedule_picks':
      // A presentation picked its random verses and videos again.
      void queryClient.invalidateQueries({
        queryKey: ['schedule', data.payload.scheduleId],
      })
      break
    case 'proposals_changed':
      // A proposal was sent, answered or withdrawn: read them again (the
      // proposals feature's PROPOSALS_KEY), as this user may.
      void queryClient.invalidateQueries({ queryKey: ['proposals'] })
      break
    case 'program_proposals_changed':
      // A change to a program was proposed, answered or withdrawn: read
      // them again (the program-proposals feature's key), as this user may.
      void queryClient.invalidateQueries({ queryKey: ['program-proposals'] })
      break
    case 'schedule_changed':
      // An approved proposal changed a program: pages showing it read it.
      void queryClient.invalidateQueries({
        queryKey: ['schedule', data.payload.scheduleId],
      })
      void queryClient.invalidateQueries({ queryKey: ['schedules'] })
      break
    case 'chat_changed':
      // A message was sent (features/chat asks for the new ones), maybe
      // while a room's first load, read before it, is on its way.
      void reloadQueries(queryClient, CHAT_QUERY_KEY)
      break
    case 'chat_keys_changed':
      // A new generation of the chat key (a device or user removed).
      void reloadQueries(queryClient, CHAT_KEYS_QUERY_KEY)
      break
    case 'sidebar_navigation':
      window.dispatchEvent(
        new CustomEvent('sidebar-navigation', { detail: data.payload }),
      )
      break
  }
}

function applySettingUpdated(queryClient: QueryClient, key: string): void {
  if (key === USAGE_DATA_SETTING) {
    void refreshConsent()
    void queryClient.invalidateQueries({ queryKey: ['analytics'] })
  }
  if (key === 'selected_bible_translations') {
    void queryClient.refetchQueries({
      queryKey: ['settings', 'selected_bible_translations'],
    })
    void queryClient.refetchQueries({ queryKey: ['bible'] })
  }
  if (key === SHOW_SUNG_MARKS_SETTING) {
    void queryClient.invalidateQueries({ queryKey: ['settings', key] })
  }
  if (key === COUNTDOWN_SETTING) {
    void queryClient.invalidateQueries({ queryKey: ['settings', key] })
    // Presentations with a countdown have it as a step only while it is on.
    void queryClient.invalidateQueries({ queryKey: ['schedule'] })
  }
  if (key === MESSAGE_TEMPLATE_SETTING) readMessageAgain(queryClient)
  if (key === 'global_keyboard_shortcuts') {
    void queryClient.invalidateQueries({
      queryKey: ['app_settings', 'global_keyboard_shortcuts'],
    })
  }
}
