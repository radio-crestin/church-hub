import type { PlaybookCheckId } from './checkIds'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { getPreacherChannel } from '../../changes/guard/preacherChannel'
import { getMixingStatus } from '../../console/consoleConnection'
import { listConsoleSetups } from '../../console-setup/store/listConsoleSetups'
import { getPlayback } from '../../recordings/playback/currentPlayback'
import { activeRecordings } from '../../recordings/recorder/activeRecordings'
import { activeRoomId } from '../../rooms/activeRoomId'
import { getRoom } from '../../rooms/getRoom'
import { listScenes } from '../../scenes/listScenes'
import { localDate } from '../../stage/localDate'
import { readStage } from '../../stage/readStage'
import type { MixingEvent } from '../../types'

type Reading = { ok: boolean; detail: string }

interface CheckReader {
  /** The events after which the reading may differ. */
  events: MixingEvent['type'][]
  read: () => Reading
}

const yes = (detail: string): Reading => ({ ok: true, detail })
const no = (detail: string): Reading => ({ ok: false, detail })

/** How each check reads the app now: from memory and the database only, never the console. */
export const CHECK_READERS: Record<PlaybookCheckId, CheckReader> = {
  'console-connected': {
    events: ['status'],
    read: () => {
      const { state, console } = getMixingStatus()
      const name = console?.name ?? console?.model ?? 'The console'
      return state === 'connected'
        ? yes(`${name} is connected`)
        : no(`No console connected (${state})`)
    },
  },
  'room-ready': {
    events: ['rooms', 'status', 'consoles'],
    read: () => {
      const room = getRoom(activeRoomId())
      return room.speakers.length > 0
        ? yes(`${room.name}: ${room.speakers.length} speakers placed`)
        : no(`${room.name} has no speakers placed yet`)
    },
  },
  'stage-planned': {
    events: ['stage', 'rooms', 'status', 'consoles'],
    read: () => {
      const stage = readStage(activeRoomId())
      const linked =
        stage.mics.filter((mic) => mic.input?.channel).length +
        stage.sources.filter((source) => source.inputs?.length).length
      return linked > 0
        ? yes(`${linked} mics and sources on console inputs`)
        : no('Nothing on the stage is linked to a console input yet')
    },
  },
  'console-setup-applied': {
    events: ['setup', 'stage', 'rooms', 'status', 'consoles'],
    read: () => {
      const [latest] = listConsoleSetups(activeRoomId(), { limit: 1 })
      if (!latest) return no('No console setup planned yet')
      return latest.status === 'applied'
        ? yes('The latest console setup is applied')
        : no(`The latest console setup is ${latest.status}`)
    },
  },
  'preacher-channel-set': {
    events: ['safety'],
    read: () => {
      const channel = getPreacherChannel()
      return channel === null
        ? no('No preacher channel chosen')
        : yes(`The preacher is on channel ${channel}, protected`)
    },
  },
  'obs-connected': {
    events: ['obs_sync'],
    read: () =>
      obsConnection.isConnected()
        ? yes('OBS is connected')
        : no('OBS is not connected'),
  },
  'recording-running': {
    events: ['recordings'],
    read: () =>
      activeRecordings.size > 0
        ? yes('A recording is running')
        : no('Nothing is recording'),
  },
  'no-playback': {
    events: ['recordings'],
    read: () => {
      const status = getPlayback()?.status
      return status === 'playing' || status === 'paused'
        ? no('A recording plays into the console (virtual soundcheck)')
        : yes('No recording plays into the console')
    },
  },
  'scene-saved-today': {
    events: ['scenes'],
    read: () => {
      const today = localDate()
      const saved = listScenes().find(
        (scene) =>
          scene.origin !== 'connect' &&
          localDate(new Date(scene.createdAt)) === today,
      )
      return saved
        ? yes(`"${saved.name}" saved today`)
        : no('No scene saved today')
    },
  },
}
