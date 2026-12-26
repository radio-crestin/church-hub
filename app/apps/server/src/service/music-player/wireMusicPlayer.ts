import {
  applyQueueOrder,
  executeCommand,
  getPlayerState,
  refreshQueueState,
  setLoop,
  setMusicSettings,
  setQueueOrder,
  setRepeatVerses,
  setStartAtZeroVolume,
  setStateCallback,
  setVolumeCallback,
} from './mpv-player'
import {
  addMultipleToNowPlaying,
  clearNowPlayingQueue,
  removeFromNowPlaying,
} from './now-playing'
import { type MusicSettings, QUEUE_ORDERS, type QueueOrder } from './types'
import {
  broadcastMusicState,
  broadcastMusicVolume,
  setMusicCommandHandler,
  setMusicStateProvider,
} from '../../websocket'
import { getFileById } from '../music/getFiles'

/**
 * The pages' music commands (music_* over the WebSocket) drive the player,
 * and its state reaches every page, a new one as it connects. The church
 * PC's server and the demo's (the browser server, its audio server a
 * stand-in) wire it the same way.
 */
export function wireMusicPlayer(): void {
  // Wire up music player state callback to WebSocket broadcast
  setStateCallback((state) => {
    broadcastMusicState(state)
  })
  setVolumeCallback(broadcastMusicVolume)

  // Register music state provider for new WebSocket clients
  setMusicStateProvider(() => getPlayerState())

  // Wire up music player WebSocket command handler (register before init so commands work immediately with default state)
  setMusicCommandHandler(async (type, payload) => {
    switch (type) {
      case 'music_play':
        await executeCommand({ type: 'play' })
        break
      case 'music_pause':
        await executeCommand({ type: 'pause' })
        break
      case 'music_stop':
        await executeCommand({ type: 'stop', pressed: true })
        break
      case 'music_seek': {
        const { time } = payload as { time: number }
        await executeCommand({ type: 'seek', time })
        break
      }
      case 'music_volume': {
        const { level } = payload as { level: number }
        await executeCommand({ type: 'volume', level })
        break
      }
      case 'music_mute': {
        const { muted } = payload as { muted: boolean }
        await executeCommand({ type: 'mute', muted })
        break
      }
      case 'music_next':
        await executeCommand({ type: 'next' })
        break
      case 'music_previous':
        await executeCommand({ type: 'previous' })
        break
      case 'music_play_index': {
        const { index } = payload as { index: number }
        await executeCommand({ type: 'play_index', index })
        break
      }
      case 'music_play_file': {
        const { fileId } = payload as { fileId: number }
        if (getFileById(fileId)) {
          await executeCommand({ type: 'play_file', fileId })
          broadcastMusicState(getPlayerState())
        }
        break
      }
      case 'music_add_to_queue': {
        const { fileIds } = payload as { fileIds: number[] }
        addMultipleToNowPlaying(fileIds)
        applyQueueOrder()
        refreshQueueState()
        broadcastMusicState(getPlayerState())
        break
      }
      case 'music_remove_from_queue': {
        const { itemId } = payload as { itemId: number }
        removeFromNowPlaying(itemId)
        refreshQueueState()
        broadcastMusicState(getPlayerState())
        break
      }
      case 'music_clear_queue':
        clearNowPlayingQueue()
        await executeCommand({ type: 'stop', pressed: true })
        refreshQueueState()
        broadcastMusicState(getPlayerState())
        break
      case 'music_queue_order': {
        const { order } = payload as { order: QueueOrder }
        if (QUEUE_ORDERS.includes(order)) {
          setQueueOrder(order)
          broadcastMusicState(getPlayerState())
        }
        break
      }
      case 'music_loop': {
        const { loop } = payload as { loop: boolean }
        setLoop(loop === true)
        break
      }
      case 'music_repeat_verses': {
        const { repeat } = payload as { repeat: boolean }
        setRepeatVerses(repeat === true)
        break
      }
      case 'music_start_at_zero_volume': {
        const { enabled } = payload as { enabled: boolean }
        setStartAtZeroVolume(enabled === true)
        break
      }
      case 'music_settings':
        await setMusicSettings(payload as Partial<MusicSettings>)
        break
      case 'music_get_state':
        refreshQueueState()
        broadcastMusicState(getPlayerState())
        break
    }
  })
}
