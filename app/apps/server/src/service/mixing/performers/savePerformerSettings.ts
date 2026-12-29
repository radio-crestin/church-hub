import { listPerformerSettings } from './listPerformerSettings'
import { requireBandSong } from './requireBandSong'
import { requirePerformer } from './requirePerformer'
import { summarizeStrip } from './summarizeStrip'
import type { ChannelSettings } from './types'
import { upsertPerformerSettings } from './upsertPerformerSettings'
import { connectedSession, readMixState } from '../console/consoleConnection'
import { MixingInputError } from '../console/mixingErrors'
import { mixerFamily } from '../family/mixerFamily'
import { requireRoom } from '../memory'
import { emitMixingEvent } from '../mixingEvents'
import { micsOf, readStage } from '../stage'

export interface SaveSettingsInput {
  performerId: string
  /** Default: the channel of their mic on the stage. */
  channel?: number
  roomId?: string
  bandId?: string
  /** Saved for this song of bandId: its band-song id or its Church Hub song id. */
  songId?: string | number
  why?: string
}

/** The channel of the first mic a performer sings into on the stage. */
function channelOf(roomId: string, performerId: string): number {
  const stage = readStage(roomId)
  const channel = micsOf(stage, performerId)
    .map((id) => stage.mics.find((m) => m.id === id)?.input?.channel)
    .find((c) => c !== undefined)
  if (channel === undefined)
    throw new MixingInputError(
      'Give the channel: the performer has no mic on a channel on the stage (room_link_performer)',
    )
  return channel
}

/**
 * Saves what a performer's channel is set to now (read from the console) as
 * their settings for this channel and song: the next service starts from it.
 */
export async function savePerformerSettings(
  input: SaveSettingsInput,
): Promise<Omit<ChannelSettings, 'lines'>> {
  requirePerformer(input.performerId)
  if (input.songId !== undefined && !input.bandId)
    throw new MixingInputError('A song needs its bandId')
  const song =
    input.bandId && input.songId !== undefined
      ? requireBandSong(input.bandId, input.songId)
      : null
  const room = requireRoom(input.roomId)
  const channel = input.channel ?? channelOf(room.id, input.performerId)
  const session = connectedSession()
  const ch = `ch/${String(channel).padStart(2, '0')}`
  const lines = (await session.driver.getSnapshotScn(ch)).filter((line) =>
    line.startsWith(`/${ch}/`),
  )
  if (lines.length === 0)
    throw new MixingInputError(
      `Channel ${channel} is not in the console's scene`,
    )
  const buses = readMixState().buses
  const kind = mixerFamily(session.address.kind)
  // X Air: sends 7-10 go to its four FX sends.
  const busName = (bus: number) =>
    kind === 'xair' && bus > 6
      ? `FX ${bus - 6}`
      : buses.find((b) => b.number === bus)?.name || `Bus ${bus}`
  const id = crypto.randomUUID()
  upsertPerformerSettings({
    id,
    performerId: input.performerId,
    channel,
    roomId: room.id,
    bandId: song ? (input.bandId ?? null) : null,
    bandSongId: song?.id ?? null,
    summary: JSON.stringify(summarizeStrip(lines, kind, channel, busName)),
    lines: JSON.stringify(lines),
    why: input.why?.trim() || null,
    savedAt: new Date(),
  })
  emitMixingEvent({ type: 'performers' })
  const saved = listPerformerSettings(input.performerId).find(
    (s) => s.id === id,
  )
  if (!saved) throw new Error('The saved settings did not stay')
  const { lines: _lines, ...readable } = saved
  return readable
}
